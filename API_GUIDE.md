# 春酒抽獎系統 API 使用指南

## 系統流程說明

### 完整抽獎流程

1. **參加者加入**
   - 每位員工用手機輸入員工編號
   - 連接到 WebSocket
   - 系統驗證員工編號並檢查是否已中獎

2. **主持人開始抽獎**
   - 主持人按下「開始抽獎」按鈕
   - 觸發 `hostDraw` 事件

3. **後端處理抽獎**
   - 從尚未中獎的員工中隨機選出一位
   - 隨機選出一個獎品（或由主持人指定）
   - 建立抽獎記錄並更新資料庫

4. **推送結果**
   - **所有人**收到 `drawResult`（顯示中獎者和獎品）
   - **中獎者**額外收到 `youWon`（顯示恭喜畫面）
   - **其他參加者**收到 `keepWaiting`（顯示未中獎訊息）

5. **重複步驟 2-4** 直到抽完所有獎品或所有員工都已抽過

---

## Socket.IO 事件詳細說明

### 參加者端

#### 1. 連線到伺服器

```javascript
import io from 'socket.io-client';

const socket = io('http://localhost:3001');
```

#### 2. 加入抽獎

**發送事件：`join`**

```javascript
socket.emit('join', {
  employeeId: 'EMP001'
});
```

**接收回應：**

成功加入：
```javascript
socket.on('joinSuccess', (data) => {
  console.log(data.message); // "歡迎 王小明！請等待主持人開始抽獎"
  console.log(data.employee); // 員工資訊
});
```

已經中過獎：
```javascript
socket.on('alreadyWon', (data) => {
  console.log(data.message); // "您已經抽過獎了"
  console.log(data.prize);   // 之前中獎的獎品
});
```

錯誤訊息：
```javascript
socket.on('error', (data) => {
  console.log(data.message); // 錯誤訊息
});
```

#### 3. 監聽抽獎結果

**所有人都會收到的事件：**

```javascript
// 抽獎結果（顯示在大螢幕）
socket.on('drawResult', (data) => {
  console.log('中獎者：', data.winner.name);
  console.log('獎品：', data.prize.name);
  console.log('獎品價值：', data.prize.value);
});
```

**只有中獎者會收到：**

```javascript
socket.on('youWon', (data) => {
  // 顯示恭喜畫面
  alert(data.message); // "🎉 恭喜您抽中 iPad Pro！"
  console.log('您中的獎品：', data.prize);
});
```

**只有未中獎者會收到：**

```javascript
socket.on('keepWaiting', (data) => {
  // 顯示繼續等待訊息
  console.log(data.message); // "很可惜，本輪未中獎，請繼續等待下一輪"
  console.log('本輪中獎者：', data.winner);
  console.log('本輪獎品：', data.prize);
});
```

#### 4. 監聽其他事件

```javascript
// 參與人數更新
socket.on('participantsUpdate', (data) => {
  console.log('目前連線人數：', data.count);
});

// 抽獎活動開始
socket.on('lotteryStarted', (data) => {
  console.log(data.message); // "抽獎活動即將開始！"
});

// 抽獎活動結束
socket.on('lotteryEnded', (data) => {
  console.log(data.message); // "抽獎活動已結束！"
  console.log('統計資料：', data.statistics);
});

// 主持人公告
socket.on('announcement', (data) => {
  console.log('公告：', data.message);
});

// 統計資料更新
socket.on('statisticsUpdate', (data) => {
  console.log('已抽獎人數：', data.employees.drawn);
  console.log('剩餘人數：', data.employees.remaining);
  console.log('剩餘獎品：', data.prizes.remaining);
});
```

---

### 主持人端

#### 1. 觸發抽獎

**發送事件：`hostDraw`**

```javascript
// 隨機選擇獎品
socket.emit('hostDraw');

// 或指定特定獎品
socket.emit('hostDraw', {
  prizeId: 1  // 指定獎品 ID
});

// 或加上主持人驗證（需要在 .env 設定 HOST_KEY）
socket.emit('hostDraw', {
  hostKey: 'your-secret-key',
  prizeId: 1
});
```

#### 2. 活動控制

```javascript
// 開始抽獎活動（通知所有人）
socket.emit('startLottery');

// 結束抽獎活動（通知所有人）
socket.emit('endLottery');

// 廣播訊息給所有參加者
socket.emit('adminBroadcast', {
  message: '請大家準備好，即將開始抽獎！',
  type: 'info'  // 'info' | 'warning' | 'success'
});
```

#### 3. 查詢資料

```javascript
// 請求統計資料
socket.emit('getStatistics');
socket.on('statisticsUpdate', (data) => {
  console.log(data);
});

// 請求所有抽獎記錄
socket.emit('getDrawRecords');
socket.on('drawRecordsUpdate', (records) => {
  console.log(records);
});

// 請求所有獎品列表
socket.emit('getPrizes');
socket.on('prizesUpdate', (prizes) => {
  console.log(prizes);
});
```

---

## REST API 端點

### 員工管理

```bash
# 取得所有員工
GET /api/employees

# 新增員工
POST /api/employees
Content-Type: application/json
{
  "employeeId": "EMP001",
  "name": "王小明",
  "roleType": "engineer",
  "department": "技術部"
}

# 批次匯入員工
POST /api/employees/bulk
Content-Type: application/json
{
  "employees": [
    {
      "employeeId": "EMP001",
      "name": "王小明",
      "roleType": "engineer",
      "department": "技術部"
    },
    {
      "employeeId": "EMP002",
      "name": "李小華",
      "roleType": "manager",
      "department": "管理部"
    }
  ]
}
```

### 獎品管理

```bash
# 取得所有獎品
GET /api/prizes

# 新增獎品
POST /api/prizes
Content-Type: application/json
{
  "name": "iPad Pro",
  "value": 30000,
  "quantity": 5,
  "imageUrl": "https://example.com/ipad.jpg"
}

# 更新獎品
PUT /api/prizes/:id
Content-Type: application/json
{
  "name": "iPad Pro",
  "value": 30000,
  "quantity": 10,
  "imageUrl": "https://example.com/ipad.jpg"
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

---

## 前端範例程式碼

### 參加者頁面（手機端）

```javascript
import io from 'socket.io-client';

const socket = io('http://localhost:3001');

// 加入抽獎
function joinLottery(employeeId) {
  socket.emit('join', { employeeId });
}

// 監聽加入結果
socket.on('joinSuccess', (data) => {
  showWelcomeMessage(data.message);
  showWaitingScreen();
});

socket.on('alreadyWon', (data) => {
  showAlreadyWonMessage(data.prize);
});

socket.on('error', (data) => {
  showErrorMessage(data.message);
});

// 監聽抽獎結果
socket.on('youWon', (data) => {
  // 🎉 顯示恭喜中獎畫面
  showCongratulationsScreen(data.prize);
  playWinAnimation();
});

socket.on('keepWaiting', (data) => {
  // 顯示未中獎訊息
  showKeepWaitingMessage(data);
});

socket.on('drawResult', (data) => {
  // 更新中獎者列表（可選）
  updateWinnersList(data.winner, data.prize);
});
```

### 主持人頁面（控制台）

```javascript
import io from 'socket.io-client';

const socket = io('http://localhost:3001');

// 開始抽獎活動
function startLottery() {
  socket.emit('startLottery');
}

// 執行抽獎
function performDraw() {
  socket.emit('hostDraw');
}

// 執行抽獎並指定獎品
function performDrawWithPrize(prizeId) {
  socket.emit('hostDraw', { prizeId });
}

// 結束抽獎
function endLottery() {
  socket.emit('endLottery');
}

// 廣播訊息
function broadcastMessage(message) {
  socket.emit('adminBroadcast', { message, type: 'info' });
}

// 監聽抽獎結果
socket.on('drawResult', (data) => {
  displayWinnerOnScreen(data.winner, data.prize);
});

// 監聽統計資料
socket.on('statisticsUpdate', (data) => {
  updateStatisticsDisplay(data);
});

// 監聽參與人數
socket.on('participantsUpdate', (data) => {
  updateParticipantCount(data.count);
});
```

### 大螢幕顯示頁面

```javascript
import io from 'socket.io-client';

const socket = io('http://localhost:3001');

// 監聽抽獎結果並顯示
socket.on('drawResult', (data) => {
  // 播放抽獎動畫
  playDrawAnimation();

  // 顯示中獎者資訊
  setTimeout(() => {
    displayWinner({
      name: data.winner.name,
      department: data.winner.department,
      prize: data.prize.name,
      prizeValue: data.prize.value,
      prizeImage: data.prize.imageUrl
    });
  }, 3000);
});

// 監聽活動開始
socket.on('lotteryStarted', (data) => {
  showStartAnimation();
});

// 監聽活動結束
socket.on('lotteryEnded', (data) => {
  showEndScreen(data.statistics);
});

// 監聽公告
socket.on('announcement', (data) => {
  showAnnouncement(data.message, data.type);
});
```

---

## 開發與測試

### 啟動伺服器

```bash
npm run dev
```

### 測試流程

1. 使用 Prisma Studio 新增測試資料：
   ```bash
   npm run prisma:studio
   ```

2. 新增員工和獎品

3. 使用 Socket.IO Client 測試連線和抽獎功能

### 重置系統

```bash
curl -X POST http://localhost:3001/api/reset
```

---

## 注意事項

1. **每位員工只能中獎一次** - 系統會自動檢查
2. **斷線重連** - 如果參加者斷線，重新輸入員工編號即可
3. **主持人權限** - 可以在 socketService.ts 中啟用 hostKey 驗證
4. **獎品數量** - 系統會自動檢查獎品剩餘數量
5. **並發控制** - 使用 Prisma Transaction 確保資料一致性

---

## 環境變數

在 `.env` 檔案中設定：

```env
DATABASE_URL="file:./prisma/lottery.db"
PORT=3001
FRONTEND_URL="http://localhost:3000"

# 選用：主持人驗證金鑰
# HOST_KEY="your-secret-key"
```
