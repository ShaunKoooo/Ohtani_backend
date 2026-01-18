# 效能分析與優化建議（250 人規模）

## 📊 你的系統規模

```
參與人數：250 人
獎品數量：約 50 個（假設）
抽獎次數：50 次
活動時長：1-2 小時
同時連線：250 個 WebSocket
```

## ✅ 結論：SQLite 完全足夠！

**不需要換資料庫。** 你的瓶頸不在資料庫，而在 WebSocket 連線管理和網路頻寬。

---

## 🎯 資料庫效能分析

### SQLite vs PostgreSQL 對你的情境

| 項目 | SQLite | PostgreSQL | 你需要嗎 |
|------|--------|-----------|---------|
| 同時讀取 | 數千次/秒 | 數萬次/秒 | ✅ SQLite 夠用 |
| 同時寫入 | 數百次/秒 | 數千次/秒 | ✅ SQLite 夠用 |
| 資料量 | 適合 GB 級 | 適合 TB 級 | ✅ SQLite 夠用（你只有幾百筆） |
| 多伺服器共享 | ❌ 不支援 | ✅ 支援 | ❌ 你只需要一台伺服器 |
| 設定複雜度 | 零設定 | 需要設定 | ✅ SQLite 更簡單 |
| 部署難度 | 超簡單 | 需要獨立資料庫 | ✅ SQLite 更方便 |

### 實際負載計算

```javascript
// 你的系統每次抽獎的資料庫操作：

1. SELECT 尚未中獎的員工
   - 250 筆員工資料
   - 需排除已中獎者（最多 50 筆）
   - 查詢時間：< 1ms

2. SELECT 可用獎品（根據角色過濾）
   - 50 筆獎品資料
   - 過濾剩餘數量 > 0
   - 查詢時間：< 1ms

3. INSERT 中獎記錄 + UPDATE 獎品數量（Transaction）
   - 寫入時間：< 5ms

總時間：< 10ms / 每次抽獎
50 次抽獎 = 500ms = 0.5 秒
```

**SQLite 輕鬆應對！** 🎉

---

## ⚡ 真正的效能瓶頸

### 1. WebSocket 連線管理 ⚠️ 重點！

250 個同時 WebSocket 連線：

```javascript
// 記憶體使用估算
const connectedUsers = new Map<string, Socket>();
// 每個 Socket 物件：約 10-50KB
// 250 個連線：250 × 50KB = 12.5MB
// Node.js 預設堆疊：512MB
// 使用率：2.4% ✅ 完全沒問題！
```

**建議：**
- ✅ 限制每個 Socket 的 buffer 大小
- ✅ 設定適當的 ping/pong timeout
- ✅ 監控連線數量

### 2. 訊息廣播

每次抽獎推送給 250 人：

```javascript
// 每次 io.emit('drawResult', data) 的成本
訊息大小：~1KB（包含員工和獎品資訊）
推送給 250 人：250 × 1KB = 250KB

// 50 次抽獎
總流量：50 × 250KB = 12.5MB
時間：在 1Gbps 網路下 < 1 秒
```

**建議：**
- ✅ 訊息壓縮（Socket.IO 自動處理）
- ✅ 只推送必要資訊
- ✅ 避免推送大圖片（改用 URL）

### 3. Node.js 單執行緒

Node.js 是單執行緒，但對你來說不是問題：

```javascript
// 你的系統大部分是 I/O 操作（非 CPU 密集）
- WebSocket 連線管理：非同步 I/O ✅
- 資料庫查詢：非同步 I/O ✅
- 隨機選擇演算法：O(n) = O(250) ✅

// CPU 使用估算
隨機選擇員工：< 1ms
過濾獎品：< 1ms
其他邏輯：< 1ms
總 CPU 時間：< 5ms / 每次抽獎
```

---

## 🚀 優化建議

### 1. Socket.IO 設定優化

已經在程式碼中加入了連線數監控。額外建議：

```javascript
// 在 src/index.ts 中的 Socket.IO 設定
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
  // 效能優化設定
  maxHttpBufferSize: 1e6,        // 1MB（限制訊息大小）
  pingTimeout: 60000,            // 60 秒（連線逾時）
  pingInterval: 25000,           // 25 秒（心跳檢查）
  transports: ['websocket'],     // 只使用 WebSocket（更快）
  perMessageDeflate: false,      // 關閉壓縮（小訊息不需要）
});
```

### 2. 資料庫連線設定

SQLite 的 better-sqlite3 adapter 已經是最佳化的選擇。額外建議：

```javascript
// 在 src/index.ts
const adapter = new PrismaBetterSqlite3({
  url: dbUrl,
  // SQLite 優化（可選）
  options: {
    // WAL 模式（寫入優化）
    pragma: {
      journal_mode: 'WAL',
    },
  },
});
```

### 3. 監控與日誌

已經加入了連線數監控。建議加入：

```javascript
// 抽獎效能監控
socket.on('hostDraw', async () => {
  const startTime = Date.now();

  // ... 抽獎邏輯 ...

  const duration = Date.now() - startTime;
  console.log(`⏱️  Draw completed in ${duration}ms`);

  if (duration > 100) {
    console.warn(`⚠️  Slow draw detected: ${duration}ms`);
  }
});
```

### 4. 前端優化

```javascript
// 參加者頁面
// ❌ 不要每次收到訊息都重新渲染整個畫面
socket.on('drawResult', (data) => {
  updateDOM(data); // ❌ 可能很慢
});

// ✅ 只更新需要變動的部分
socket.on('drawResult', (data) => {
  updateWinnerDisplay(data.winner);
  updatePrizeDisplay(data.prize);
});
```

---

## 🧪 壓力測試建議

### 測試腳本

建立 `load-test.js` 測試 250 個同時連線：

```javascript
import { io } from 'socket.io-client';

const TOTAL_CONNECTIONS = 250;
const sockets = [];

console.log(`🧪 Starting load test with ${TOTAL_CONNECTIONS} connections...`);

for (let i = 1; i <= TOTAL_CONNECTIONS; i++) {
  const socket = io('http://localhost:3001');

  socket.on('connect', () => {
    // 模擬員工加入
    socket.emit('join', { employeeId: `TEST${String(i).padStart(3, '0')}` });
  });

  socket.on('joinSuccess', () => {
    console.log(`✅ Connection ${i}/${TOTAL_CONNECTIONS} joined`);
  });

  sockets.push(socket);
}

// 等待所有連線建立
setTimeout(() => {
  console.log(`\n📊 All connections established!`);
  console.log(`Connected sockets: ${sockets.length}`);

  // 測試廣播效能
  const start = Date.now();
  sockets[0].emit('hostDraw');

  sockets[0].on('drawResult', () => {
    const duration = Date.now() - start;
    console.log(`⏱️  Broadcast received in ${duration}ms`);
  });
}, 5000);
```

執行：
```bash
node load-test.js
```

### 預期結果

對於 250 個連線：
- ✅ 連線建立時間：< 5 秒
- ✅ 訊息廣播時間：< 100ms
- ✅ 記憶體使用：< 100MB
- ✅ CPU 使用：< 10%

---

## 📈 什麼時候需要升級？

| 情境 | 是否需要升級資料庫 | 原因 |
|------|------------------|------|
| 250 人參加 | ❌ 不需要 | SQLite 完全足夠 |
| 500 人參加 | ❌ 不需要 | 瓶頸在 WebSocket，不是資料庫 |
| 1000 人參加 | ❌ 不需要 | 需要優化 WebSocket，但資料庫沒問題 |
| 5000+ 人參加 | ⚠️ 可能需要 | 考慮多台伺服器 + 負載平衡 |
| 需要多台伺服器 | ✅ 需要 | 改用 PostgreSQL + Redis |
| 需要即時分析 | ⚠️ 可能需要 | PostgreSQL 有更好的分析功能 |

### 如果真的要升級，推薦架構

```
250-1000 人：
└─ 單台伺服器 + SQLite ✅ 你現在的架構

1000-5000 人：
├─ 單台伺服器 + PostgreSQL
└─ Redis（用於 Session 管理）

5000+ 人：
├─ 多台 Web 伺服器（負載平衡）
├─ Redis（用於 Session 同步）
└─ PostgreSQL（主從複寫）
```

---

## 💡 實際部署建議

### 伺服器規格建議（250 人）

```yaml
最低需求：
  CPU: 2 核心
  RAM: 2GB
  硬碟: 10GB
  網路: 10Mbps

建議規格：
  CPU: 4 核心
  RAM: 4GB
  硬碟: 20GB SSD
  網路: 100Mbps
```

### 雲端平台選擇

| 平台 | 方案 | 費用 | 足夠嗎 |
|------|------|------|--------|
| Heroku | Hobby ($7/月) | $7 | ✅ 足夠 |
| DigitalOcean | Droplet 2GB ($12/月) | $12 | ✅ 足夠 |
| AWS | t3.small ($15/月) | $15 | ✅ 足夠 |
| Render | Starter ($7/月) | $7 | ✅ 足夠 |
| Railway | Starter ($5/月) | $5 | ✅ 足夠 |

### 部署檢查清單

- [ ] 設定環境變數（.env）
- [ ] 執行資料庫遷移（prisma migrate deploy）
- [ ] 匯入員工資料
- [ ] 設定獎品資料
- [ ] 測試 WebSocket 連線
- [ ] 進行壓力測試
- [ ] 設定監控（連線數、記憶體）
- [ ] 準備備份計畫

---

## 🎯 總結

### ✅ 你的系統完全不需要換資料庫

**原因：**
1. 資料量很小（250 筆員工 + 50 筆獎品）
2. 寫入操作很少（每次抽獎只寫入 1 筆）
3. SQLite 可以輕鬆處理你的負載
4. 部署和維護更簡單

### 🎯 真正需要關注的是

1. **WebSocket 連線管理** ← 這才是重點
2. **網路頻寬**
3. **前端效能**（不要過度渲染）
4. **伺服器記憶體**（監控連線數）

### 🚀 下一步

1. 完成前端開發
2. 進行壓力測試（使用 load-test.js）
3. 監控實際使用情況
4. 如果遇到效能問題，先優化 WebSocket 而不是資料庫

**你的架構設計很好，繼續使用 SQLite 吧！** 🎉

---

## 📞 效能問題檢測

如果活動時遇到效能問題，檢查：

```bash
# 1. 檢查連線數
# 在伺服器 console 會每 30 秒顯示
👥 Current connections: 250

# 2. 檢查記憶體使用
# Mac/Linux
top -p $(pgrep node)

# 3. 檢查資料庫大小
ls -lh prisma/lottery.db
# 預期：< 1MB

# 4. 檢查抽獎速度
# 伺服器 console 會顯示
🎲 Host triggered draw...
🎉 張工程師 won AirPods Pro!
# 如果超過 1 秒才出現結果，才需要優化
```

有任何效能問題隨時問我！
