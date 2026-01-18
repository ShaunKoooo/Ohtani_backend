# 快速測試指南

## 🚀 啟動系統

```bash
# 1. 啟動伺服器
npm run dev

# 2. 開啟另一個終端機，啟動 Prisma Studio（可選）
npm run prisma:studio
```

## 📝 準備測試資料

### 方法 1：使用 Prisma Studio（推薦）

1. 在瀏覽器開啟 `http://localhost:5555`
2. 點選 `Employee` 表格，新增幾位員工
3. 點選 `Prize` 表格，新增幾個獎品

### 方法 2：使用 API

```bash
# 新增員工
curl -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{
    "employeeId": "EMP001",
    "name": "王小明",
    "roleType": "engineer",
    "department": "技術部"
  }'

# 批次新增員工
curl -X POST http://localhost:3001/api/employees/bulk \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      {"employeeId": "EMP002", "name": "李小華", "roleType": "manager", "department": "管理部"},
      {"employeeId": "EMP003", "name": "張大同", "roleType": "engineer", "department": "技術部"},
      {"employeeId": "EMP004", "name": "陳美玲", "roleType": "designer", "department": "設計部"},
      {"employeeId": "EMP005", "name": "林志明", "roleType": "engineer", "department": "技術部"}
    ]
  }'

# 新增獎品
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "iPad Pro",
    "value": 30000,
    "quantity": 2
  }'

curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "AirPods Pro",
    "value": 7000,
    "quantity": 3
  }'

curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "星巴克禮券",
    "value": 500,
    "quantity": 5
  }'
```

## 🧪 測試 Socket.IO

### 使用 Node.js 測試腳本

建立一個測試檔案 `test-socket.js`：

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3001');

// 連線成功
socket.on('connect', () => {
  console.log('✅ 已連線到伺服器');

  // 模擬參加者加入
  console.log('\n👤 模擬員工 EMP001 加入...');
  socket.emit('join', { employeeId: 'EMP001' });
});

// 加入成功
socket.on('joinSuccess', (data) => {
  console.log('✅ 加入成功:', data.message);
  console.log('員工資訊:', data.employee);
});

// 已經中過獎
socket.on('alreadyWon', (data) => {
  console.log('⚠️ 已經中過獎:', data.message);
  console.log('獎品:', data.prize);
});

// 中獎通知（只有中獎者會收到）
socket.on('youWon', (data) => {
  console.log('\n🎉🎉🎉 恭喜中獎！🎉🎉🎉');
  console.log(data.message);
  console.log('獎品:', data.prize);
});

// 未中獎通知
socket.on('keepWaiting', (data) => {
  console.log('\n😔 未中獎:', data.message);
  console.log('本輪中獎者:', data.winner);
  console.log('本輪獎品:', data.prize);
});

// 抽獎結果（所有人都會收到）
socket.on('drawResult', (data) => {
  console.log('\n📢 抽獎結果公告');
  console.log('中獎者:', data.winner.name);
  console.log('部門:', data.winner.department);
  console.log('獎品:', data.prize.name);
  console.log('價值:', data.prize.value);
});

// 參與人數更新
socket.on('participantsUpdate', (data) => {
  console.log(`\n👥 目前連線人數: ${data.count}`);
});

// 抽獎活動開始
socket.on('lotteryStarted', (data) => {
  console.log('\n🚀 抽獎活動開始！');
  console.log(data.message);
});

// 抽獎活動結束
socket.on('lotteryEnded', (data) => {
  console.log('\n🏁 抽獎活動結束！');
  console.log(data.message);
});

// 錯誤訊息
socket.on('error', (data) => {
  console.error('\n❌ 錯誤:', data.message);
});

// 主持人功能測試（5秒後自動執行）
setTimeout(() => {
  console.log('\n🎲 模擬主持人觸發抽獎...');
  socket.emit('hostDraw');
}, 5000);
```

執行測試：

```bash
node test-socket.js
```

### 使用瀏覽器測試

在瀏覽器 Console 中執行：

```javascript
// 1. 載入 Socket.IO Client（如果頁面沒有的話）
const script = document.createElement('script');
script.src = 'https://cdn.socket.io/4.5.4/socket.io.min.js';
document.head.appendChild(script);

// 2. 連線（等 script 載入完成後執行）
const socket = io('http://localhost:3001');

// 3. 加入抽獎
socket.emit('join', { employeeId: 'EMP001' });

// 4. 監聽事件
socket.on('joinSuccess', (data) => {
  console.log('✅ 加入成功:', data);
});

socket.on('youWon', (data) => {
  console.log('🎉 恭喜中獎!', data);
});

socket.on('keepWaiting', (data) => {
  console.log('😔 未中獎', data);
});

socket.on('drawResult', (data) => {
  console.log('📢 抽獎結果:', data);
});

// 5. 主持人觸發抽獎
socket.emit('hostDraw');
```

## 📊 測試 REST API

```bash
# 查看所有員工
curl http://localhost:3001/api/employees

# 查看所有獎品
curl http://localhost:3001/api/prizes

# 查看抽獎記錄
curl http://localhost:3001/api/draw-records

# 查看統計資料
curl http://localhost:3001/api/statistics
```

## 🔄 重置系統

測試完後重置資料：

```bash
curl -X POST http://localhost:3001/api/reset
```

## ✅ 測試檢查清單

- [ ] 伺服器成功啟動
- [ ] 可以新增員工
- [ ] 可以新增獎品
- [ ] 參加者可以加入抽獎
- [ ] 主持人可以觸發抽獎
- [ ] 中獎者收到 `youWon` 事件
- [ ] 未中獎者收到 `keepWaiting` 事件
- [ ] 所有人收到 `drawResult` 事件
- [ ] 同一員工不能重複中獎
- [ ] 獎品數量正確遞減
- [ ] 統計資料正確更新
- [ ] 可以成功重置系統

## 🎯 完整測試流程

1. **啟動伺服器**
   ```bash
   npm run dev
   ```

2. **新增測試資料**（使用上面的 curl 指令）

3. **開啟多個終端機模擬多位參加者**
   ```bash
   # 終端機 1 - 參加者 1
   node test-socket.js  # 修改 employeeId 為 EMP001

   # 終端機 2 - 參加者 2
   node test-socket.js  # 修改 employeeId 為 EMP002

   # 終端機 3 - 參加者 3
   node test-socket.js  # 修改 employeeId 為 EMP003
   ```

4. **在其中一個終端機觸發抽獎**
   ```javascript
   socket.emit('hostDraw');
   ```

5. **觀察結果**
   - 一位參加者應該收到「恭喜中獎」
   - 其他參加者收到「繼續等候」
   - 所有人都看到中獎結果

6. **重複步驟 4，直到所有獎品發完**

7. **驗證資料**
   ```bash
   curl http://localhost:3001/api/draw-records
   curl http://localhost:3001/api/statistics
   ```

8. **重置系統**
   ```bash
   curl -X POST http://localhost:3001/api/reset
   ```

## 🐛 常見問題

### 問題 1：連線失敗
確認伺服器是否正在運行：
```bash
curl http://localhost:3001/health
```

### 問題 2：員工編號不存在
先確認員工是否已新增到資料庫：
```bash
curl http://localhost:3001/api/employees
```

### 問題 3：沒有獎品可抽
確認是否有剩餘獎品：
```bash
curl http://localhost:3001/api/prizes
```

### 問題 4：資料庫檔案不存在
執行資料庫遷移：
```bash
npm run prisma:migrate
```

## 📱 下一步：開發前端

後端已經完成！現在你可以：

1. **開發參加者頁面（手機端）**
   - 輸入員工編號
   - 顯示等待畫面
   - 顯示中獎/未中獎結果

2. **開發主持人控制台**
   - 顯示參與人數
   - 觸發抽獎按鈕
   - 查看統計資料
   - 管理員工和獎品

3. **開發大螢幕展示頁面**
   - 顯示抽獎動畫
   - 展示中獎者資訊
   - 顯示獎品資訊

參考 [API_GUIDE.md](./API_GUIDE.md) 查看完整的前端範例程式碼！
