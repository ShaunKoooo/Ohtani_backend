# 春酒抽獎系統後端 API

這是一個基於 Express + Socket.IO + Prisma 的即時春酒抽獎系統。

## ✨ 功能特色

- 🎲 **即時抽獎** - 主持人觸發，後端隨機選出中獎者
- 🔔 **即時推播** - 透過 WebSocket 即時推送抽獎結果
- 👥 **參加者管理** - 員工輸入編號加入抽獎
- 🎁 **獎品管理** - 新增、編輯、刪除獎品
- 📊 **統計資料** - 即時顯示參與人數、中獎情況
- 🔒 **防重複中獎** - 每位員工只能中獎一次
- 🎯 **公平抽獎** - 隨機選擇演算法確保公平性

## 🎯 系統流程

1. **參加者加入**
   - 員工用手機輸入員工編號
   - 系統驗證員工身份
   - 檢查是否已中獎

2. **主持人觸發抽獎**
   - 按下「開始抽獎」按鈕
   - 後端從尚未中獎的員工中隨機選出一位
   - 隨機分配一個獎品（或由主持人指定）

3. **即時推播結果**
   - **所有人**：看到中獎者和獎品資訊（大螢幕顯示）
   - **中獎者**：收到「恭喜中獎」訊息
   - **其他參加者**：收到「繼續等候」訊息

4. **重複抽獎**
   - 持續進行直到所有獎品發完或所有員工都已抽過

## 🚀 快速開始

### 安裝

```bash
npm install
```

### 設定環境變數

複製 `.env.example` 為 `.env`：

```bash
cp .env.example .env
```

### 執行資料庫遷移

```bash
npm run prisma:migrate
```

### 啟動開發伺服器

```bash
npm run dev
```

伺服器將在 `http://localhost:3001` 啟動。

## 📦 技術棧

- **Node.js** + **TypeScript**
- **Express** - Web 框架
- **Socket.IO** - WebSocket 即時通訊
- **Prisma 7** - ORM 資料庫工具（使用 better-sqlite3 adapter）
- **SQLite** - 資料庫

## 📝 NPM 指令

```bash
npm run dev             # 啟動開發伺服器（支援熱重載）
npm run build           # 編譯 TypeScript
npm start               # 啟動生產環境伺服器
npm run prisma:generate # 生成 Prisma Client
npm run prisma:migrate  # 執行資料庫遷移
npm run prisma:studio   # 開啟 Prisma Studio
npm run prisma:reset    # 重置資料庫
```

## 🔌 Socket.IO 事件

### 參加者端

```javascript
// 連線
const socket = io('http://localhost:3001');

// 加入抽獎
socket.emit('join', { employeeId: 'EMP001' });

// 監聽加入成功
socket.on('joinSuccess', (data) => {
  console.log(data.message); // 歡迎訊息
});

// 監聽中獎通知（只有中獎者會收到）
socket.on('youWon', (data) => {
  alert(`🎉 ${data.message}`);
  // 顯示恭喜畫面
});

// 監聽未中獎通知
socket.on('keepWaiting', (data) => {
  console.log(data.message); // 繼續等候
});

// 監聽抽獎結果（所有人都會收到）
socket.on('drawResult', (data) => {
  console.log('中獎者：', data.winner.name);
  console.log('獎品：', data.prize.name);
});
```

### 主持人端

```javascript
// 觸發抽獎
socket.emit('hostDraw');

// 或指定特定獎品
socket.emit('hostDraw', { prizeId: 1 });

// 開始抽獎活動
socket.emit('startLottery');

// 結束抽獎活動
socket.emit('endLottery');

// 廣播訊息
socket.emit('adminBroadcast', {
  message: '即將開始抽獎！',
  type: 'info'
});

// 取得統計資料
socket.emit('getStatistics');
socket.on('statisticsUpdate', (data) => {
  console.log(data);
});
```

## 🌐 REST API

### 健康檢查

```bash
GET /health
```

### 員工管理

```bash
# 取得所有員工
GET /api/employees

# 新增員工
POST /api/employees
{
  "employeeId": "EMP001",
  "name": "王小明",
  "roleType": "engineer",
  "department": "技術部"
}

# 批次匯入員工
POST /api/employees/bulk
{
  "employees": [
    { "employeeId": "EMP001", "name": "王小明", "roleType": "engineer" },
    { "employeeId": "EMP002", "name": "李小華", "roleType": "manager" }
  ]
}
```

### 獎品管理

```bash
# 取得所有獎品
GET /api/prizes

# 新增獎品
POST /api/prizes
{
  "name": "iPad Pro",
  "value": 30000,
  "quantity": 5,
  "imageUrl": "https://example.com/ipad.jpg"
}

# 更新獎品
PUT /api/prizes/:id
{
  "name": "iPad Pro",
  "value": 30000,
  "quantity": 10
}

# 刪除獎品
DELETE /api/prizes/:id
```

### 抽獎記錄

```bash
# 取得所有抽獎記錄
GET /api/draw-records

# 取得統計資料
GET /api/statistics
```

### 系統管理

```bash
# 重置系統（刪除所有抽獎記錄，重置獎品數量）
POST /api/reset
```

## 📊 資料庫結構

### Employee（員工）

| 欄位 | 類型 | 說明 |
|------|------|------|
| id | Int | 主鍵 |
| employeeId | String | 員工編號（唯一） |
| name | String | 姓名 |
| roleType | String | 職位類型 |
| department | String | 部門（選填） |
| createdAt | DateTime | 建立時間 |

### Prize（獎品）

| 欄位 | 類型 | 說明 |
|------|------|------|
| id | Int | 主鍵 |
| name | String | 獎品名稱 |
| value | Int | 獎品價值 |
| quantity | Int | 總數量 |
| remaining | Int | 剩餘數量 |
| imageUrl | String | 圖片網址（選填） |
| createdAt | DateTime | 建立時間 |

### DrawRecord（抽獎記錄）

| 欄位 | 類型 | 說明 |
|------|------|------|
| id | Int | 主鍵 |
| employeeId | String | 員工編號（唯一） |
| prizeId | Int | 獎品 ID |
| prizeName | String | 獎品名稱 |
| prizeValue | Int | 獎品價值 |
| drawnAt | DateTime | 抽獎時間 |

## 🔧 開發工具

### Prisma Studio

視覺化資料庫管理工具：

```bash
npm run prisma:studio
```

在瀏覽器開啟 `http://localhost:5555` 即可管理資料。

### 重置資料庫

測試時清空資料：

```bash
# 方法 1：使用 API
curl -X POST http://localhost:3001/api/reset

# 方法 2：重置資料庫結構
npm run prisma:reset
```

## 📱 前端整合範例

詳細的前端整合範例請參考 [`API_GUIDE.md`](./API_GUIDE.md)。

包含：
- 參加者頁面（手機端）
- 主持人控制台
- 大螢幕顯示頁面

## ⚠️ 注意事項

1. **每位員工只能中獎一次** - `DrawRecord.employeeId` 是唯一的
2. **獎品數量控制** - 系統會自動檢查並更新剩餘數量
3. **並發安全** - 使用 Prisma Transaction 確保資料一致性
4. **連線管理** - 參加者斷線後可重新連線
5. **主持人權限** - 可在程式碼中啟用 hostKey 驗證

## 🔐 環境變數

在 `.env` 檔案中設定：

```env
DATABASE_URL="file:./prisma/lottery.db"
PORT=3001
FRONTEND_URL="http://localhost:3000"

# 選用：主持人驗證金鑰
# HOST_KEY="your-secret-key"
```

## 📄 授權

MIT

---

## 📚 相關文件

- [API_GUIDE.md](./API_GUIDE.md) - 完整的 API 使用指南
- [Prisma 文件](https://www.prisma.io/docs)
- [Socket.IO 文件](https://socket.io/docs/v4/)
