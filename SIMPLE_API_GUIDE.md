# 春酒抽獎系統 API 指南（簡化版 - 無 WebSocket）

## 🎯 系統說明

這是一個純 REST API 的抽獎系統，**不需要 WebSocket**，適合以下使用情境：

### 使用流程

1. **後台管理員**
   - 預先匯入員工資料（員工編號、姓名、角色 A/B）
   - 設定獎品（名稱、價值、數量）

2. **大螢幕顯示頁面**
   - 每秒輪詢 `GET /api/draw/latest?limit=10` 取得最新中獎者
   - 顯示中獎者姓名、員工編號、獎品
   - 支援批次抽獎輸入（一次抽 10 人）

3. **抽獎方式**
   - 批次抽獎：`POST /api/draw/batch { count: 10, prizeId: 1 }`
   - 自動處理角色權限（A 可抽所有，B 只能抽萬元以下）

---

## 📋 完整 API 列表

### 員工管理

#### 1. 批次匯入員工
```http
POST /api/employees/batch
Content-Type: application/json

{
  "employees": [
    {
      "employeeId": "A001",
      "name": "王董事長",
      "roleType": "A",
      "department": "董事會"
    },
    {
      "employeeId": "B001",
      "name": "張工程師",
      "roleType": "B",
      "department": "技術部"
    }
  ]
}
```

**回應：**
```json
{
  "success": true,
  "count": 2,
  "message": "成功匯入 2 位員工"
}
```

#### 2. 新增單一員工
```http
POST /api/employees
Content-Type: application/json

{
  "employeeId": "A002",
  "name": "李總經理",
  "roleType": "A",
  "department": "管理部"
}
```

#### 3. 查詢所有員工
```http
GET /api/employees
```

**回應：**
```json
{
  "success": true,
  "employees": [
    {
      "id": 1,
      "employeeId": "A001",
      "name": "王董事長",
      "roleType": "A",
      "department": "董事會",
      "hasDrawn": false,
      "prize": null,
      "createdAt": "2026-01-18T10:00:00Z"
    }
  ],
  "total": 1
}
```

#### 4. 刪除員工
```http
DELETE /api/employees/:id
```

---

### 獎品管理

#### 1. 新增獎品
```http
POST /api/prizes
Content-Type: application/json

{
  "name": "iPhone 15 Pro",
  "value": 35000,
  "quantity": 2,
  "imageUrl": "https://example.com/iphone.jpg"
}
```

#### 2. 查詢所有獎品
```http
GET /api/prizes
```

**回應：**
```json
{
  "success": true,
  "prizes": [
    {
      "id": 1,
      "name": "iPhone 15 Pro",
      "value": 35000,
      "quantity": 2,
      "remaining": 2,
      "imageUrl": "https://example.com/iphone.jpg",
      "createdAt": "2026-01-18T10:00:00Z"
    }
  ],
  "total": 1
}
```

#### 3. 更新獎品
```http
PUT /api/prizes/:id
Content-Type: application/json

{
  "name": "iPhone 15 Pro Max",
  "value": 40000,
  "quantity": 3
}
```

#### 4. 刪除獎品
```http
DELETE /api/prizes/:id
```

---

### 抽獎功能

#### 1. 批次抽獎（核心功能）
```http
POST /api/draw/batch
Content-Type: application/json

{
  "count": 10,
  "prizeId": 1
}
```

**說明：**
- `count`: 要抽幾次（必填，1-100）
- `prizeId`: 指定獎品 ID（選填，不指定則隨機）

**範例：一次抽 10 個 1000 元的獎品**
```bash
# 先查詢獎品 ID
curl http://localhost:3001/api/prizes

# 假設 1000 元獎品的 ID 是 3
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{
    "count": 10,
    "prizeId": 3
  }'
```

**回應：**
```json
{
  "success": true,
  "results": [
    {
      "success": true,
      "employee": {
        "id": "A001",
        "name": "王董事長",
        "roleType": "A",
        "department": "董事會"
      },
      "prize": {
        "id": 3,
        "name": "星巴克禮券",
        "value": 1000,
        "imageUrl": null
      },
      "drawnAt": "2026-01-18T10:30:00Z"
    },
    {
      "success": false,
      "message": "🎤 請大喊老闆加碼！",
      "employee": {
        "id": "B001",
        "name": "張工程師",
        "roleType": "B"
      },
      "reason": "role_not_eligible"
    }
  ],
  "summary": {
    "total": 10,
    "succeeded": 9,
    "failed": 1,
    "stopped": false,
    "stopReason": ""
  }
}
```

#### 2. 查詢所有抽獎記錄
```http
GET /api/draw/records
```

#### 3. 查詢最新中獎者（大螢幕用）
```http
GET /api/draw/latest?limit=10
```

**說明：**
- 用於大螢幕輪詢顯示
- 建議前端每 2-3 秒輪詢一次
- `limit`: 要取得幾筆最新記錄（預設 10）

**回應：**
```json
{
  "success": true,
  "records": [
    {
      "id": 15,
      "employee": {
        "id": "A001",
        "name": "王董事長",
        "roleType": "A",
        "department": "董事會"
      },
      "prize": {
        "id": 1,
        "name": "iPhone 15 Pro",
        "value": 35000,
        "imageUrl": "https://example.com/iphone.jpg"
      },
      "drawnAt": "2026-01-18T10:35:00Z"
    }
  ],
  "total": 1
}
```

---

### 統計資料

#### GET /api/stats
取得完整統計資料

**回應：**
```json
{
  "success": true,
  "stats": {
    "employees": {
      "total": 250,
      "drawn": 50,
      "undrawn": 200,
      "roleA": 80,
      "roleB": 170
    },
    "prizes": {
      "total": 100,
      "remaining": 50,
      "totalValue": 1000000,
      "distributedValue": 500000,
      "byValue": [
        { "range": "0-10000", "count": 80, "remaining": 30 },
        { "range": "10000+", "count": 20, "remaining": 20 }
      ]
    },
    "draws": {
      "total": 50,
      "avgValue": 10000,
      "maxValue": 35000,
      "minValue": 500
    }
  }
}
```

---

### 系統管理

#### POST /api/reset
重置抽獎系統

```http
POST /api/reset
Content-Type: application/json

{
  "confirm": true
}
```

---

## 🖥️ 前端實作建議

### 1. 後台管理頁面

**功能：**
- 員工管理（新增、匯入、查看列表）
- 獎品管理（新增、編輯、刪除）
- 批次抽獎控制
- 統計資料顯示

**批次抽獎範例：**
```javascript
// 使用者選擇要抽的獎品和數量
async function batchDraw(prizeId, count) {
  const response = await fetch('http://localhost:3001/api/draw/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count, prizeId })
  });

  const result = await response.json();

  if (result.success) {
    alert(`成功抽出 ${result.summary.succeeded} 位中獎者！`);

    // 顯示「老闆加碼」訊息
    const failedResults = result.results.filter(r => !r.success);
    if (failedResults.length > 0) {
      alert(`${failedResults.length} 位員工需要老闆加碼！`);
    }
  }
}
```

---

### 2. 大螢幕顯示頁面

**功能：**
- 輪詢顯示最新中獎者
- 顯示中獎者姓名、員工編號、獎品
- 自動更新（不需要手動重新整理）

**輪詢範例：**
```javascript
// 每 2 秒輪詢一次最新中獎者
let lastRecordId = 0;

async function pollLatestWinners() {
  const response = await fetch('http://localhost:3001/api/draw/latest?limit=1');
  const data = await response.json();

  if (data.success && data.records.length > 0) {
    const latestRecord = data.records[0];

    // 如果是新的中獎記錄，顯示動畫
    if (latestRecord.id > lastRecordId) {
      lastRecordId = latestRecord.id;
      displayWinner(latestRecord);
    }
  }
}

function displayWinner(record) {
  // 播放動畫
  playAnimation();

  // 顯示中獎者資訊
  document.querySelector('.winner-name').textContent = record.employee.name;
  document.querySelector('.winner-id').textContent = record.employee.id;
  document.querySelector('.prize-name').textContent = record.prize.name;
  document.querySelector('.prize-value').textContent = `NT$ ${record.prize.value.toLocaleString()}`;
}

// 開始輪詢
setInterval(pollLatestWinners, 2000);
```

**React 範例：**
```jsx
function BigScreen() {
  const [latestWinners, setLatestWinners] = useState([]);

  useEffect(() => {
    const interval = setInterval(async () => {
      const res = await fetch('http://localhost:3001/api/draw/latest?limit=5');
      const data = await res.json();
      if (data.success) {
        setLatestWinners(data.records);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div>
      <h1>最新中獎者</h1>
      {latestWinners.map(record => (
        <div key={record.id}>
          <h2>{record.employee.name} ({record.employee.id})</h2>
          <p>獎品：{record.prize.name}</p>
          <p>價值：NT$ {record.prize.value.toLocaleString()}</p>
        </div>
      ))}
    </div>
  );
}
```

---

## 🎲 批次抽獎使用範例

### 範例 1：一次抽 10 個 1000 元禮券

```bash
# 1. 先查詢獎品列表，找到 1000 元禮券的 ID
curl http://localhost:3001/api/prizes | jq '.prizes[] | select(.value == 1000)'

# 假設 ID 是 5

# 2. 批次抽獎 10 次
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{
    "count": 10,
    "prizeId": 5
  }'
```

### 範例 2：隨機抽獎（不指定獎品）

```bash
# 系統會根據每位中獎者的角色自動選擇適合的獎品
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{
    "count": 5
  }'
```

---

## ⚠️ 重要說明

### 1. 角色權限自動驗證

**A 角色（主管）：**
- ✅ 可以抽所有獎品（包含萬元以上）

**B 角色（員工）：**
- ✅ 可以抽萬元以下獎品（value < 10000）
- ❌ 無法抽萬元以上獎品

**系統行為：**
- 如果 B 角色被選中，但指定的獎品是高價獎品 → 顯示「老闆加碼」，繼續下一輪
- 如果 B 角色被選中，沒有指定獎品 → 自動從萬元以下獎品中隨機選

### 2. 「老闆加碼」機制

**觸發條件：**
1. B 角色被選中，但只剩萬元以上獎品
2. 指定的獎品已抽完
3. 該角色沒有適合的獎品

**系統行為：**
- 回傳 `success: false` 和訊息「🎤 請大喊老闆加碼！」
- **不會停止**抽獎，繼續抽下一位
- 主持人可以臨時加碼新增獎品

### 3. 大螢幕輪詢建議

**推薦設定：**
- 輪詢間隔：2-3 秒
- 每次取得：1-5 筆最新記錄
- 使用 `lastRecordId` 判斷是否有新中獎者

```javascript
// 避免重複顯示
if (latestRecord.id > lastDisplayedId) {
  // 這是新的中獎者，播放動畫
  showWinnerAnimation(latestRecord);
  lastDisplayedId = latestRecord.id;
}
```

---

## 🧪 完整測試流程

### 1. 啟動伺服器
```bash
npm run dev
```

### 2. 匯入員工資料
```bash
curl -X POST http://localhost:3001/api/employees/batch \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      {"employeeId": "A001", "name": "王董事長", "roleType": "A"},
      {"employeeId": "A002", "name": "李總經理", "roleType": "A"},
      {"employeeId": "B001", "name": "張工程師", "roleType": "B"},
      {"employeeId": "B002", "name": "陳設計師", "roleType": "B"},
      {"employeeId": "B003", "name": "林業務", "roleType": "B"}
    ]
  }'
```

### 3. 新增獎品
```bash
# 高價獎品（只有 A 角色可抽）
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "iPhone 15 Pro", "value": 35000, "quantity": 2}'

# 中價獎品（A 和 B 都可以抽）
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "AirPods Pro", "value": 7000, "quantity": 5}'

# 低價獎品（A 和 B 都可以抽）
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "星巴克禮券", "value": 1000, "quantity": 10}'
```

### 4. 執行批次抽獎
```bash
# 查詢獎品列表，找到星巴克禮券的 ID
curl http://localhost:3001/api/prizes | jq '.prizes[] | select(.name == "星巴克禮券")'

# 假設 ID 是 3，一次抽 10 個
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 10, "prizeId": 3}'
```

### 5. 查看最新中獎者（模擬大螢幕）
```bash
# 查詢最新 5 筆中獎記錄
curl http://localhost:3001/api/draw/latest?limit=5 | jq
```

### 6. 查看統計資料
```bash
curl http://localhost:3001/api/stats | jq
```

### 7. 重置系統
```bash
curl -X POST http://localhost:3001/api/reset \
  -H "Content-Type: application/json" \
  -d '{"confirm": true}'
```

---

## 📱 前端頁面設計

### 頁面 1：後台管理（管理員使用）

**功能模組：**
```
後台管理
├── 員工管理
│   ├── 批次匯入（Excel/CSV）
│   ├── 新增員工
│   └── 員工列表（顯示是否已抽獎）
│
├── 獎品管理
│   ├── 新增獎品
│   ├── 編輯獎品
│   └── 獎品列表（顯示剩餘數量）
│
├── 抽獎控制
│   ├── 選擇獎品
│   ├── 輸入抽獎人數
│   └── [開始批次抽獎] 按鈕
│
└── 統計資料
    ├── 員工統計
    ├── 獎品統計
    └── 中獎記錄
```

**批次抽獎界面：**
```
┌──────────────────────────────┐
│  批次抽獎                     │
├──────────────────────────────┤
│  選擇獎品：                   │
│  [ 星巴克禮券 (1000元) ▼ ]   │
│                              │
│  抽獎人數：                   │
│  [ 10 ]                      │
│                              │
│  [ 開始抽獎 ]                 │
└──────────────────────────────┘
```

### 頁面 2：大螢幕顯示（投影用）

**功能：**
- 自動輪詢最新中獎者
- 全螢幕顯示
- 動畫效果

**顯示內容：**
```
┌───────────────────────────────────┐
│                                   │
│         🎉 恭喜中獎 🎉            │
│                                   │
│      王董事長 (A001)              │
│                                   │
│      獎品：iPhone 15 Pro          │
│      價值：NT$ 35,000             │
│                                   │
│      [獎品圖片]                   │
│                                   │
└───────────────────────────────────┘
```

**輪詢邏輯：**
```javascript
// 前端每 2 秒輪詢一次
setInterval(async () => {
  const res = await fetch('/api/draw/latest?limit=1');
  const data = await res.json();

  if (data.records.length > 0) {
    const latest = data.records[0];
    if (latest.id > lastDisplayedId) {
      // 有新的中獎者，播放動畫
      showWinner(latest);
      lastDisplayedId = latest.id;
    }
  }
}, 2000);
```

---

## ✅ 完整工作流程

### 活動前準備

1. 管理員匯入員工資料
   ```bash
   POST /api/employees/batch
   ```

2. 管理員設定獎品
   ```bash
   POST /api/prizes
   ```

3. 打開大螢幕頁面（開始輪詢）

### 活動進行中

1. 管理員在後台選擇：
   - 要抽哪個獎品（例如：1000 元禮券）
   - 要抽幾個（例如：10 個）

2. 按下「開始批次抽獎」按鈕
   ```bash
   POST /api/draw/batch { count: 10, prizeId: 3 }
   ```

3. 大螢幕自動顯示中獎者（透過輪詢）

4. 重複步驟 1-3，直到所有獎品發完

### 活動後

1. 查看統計報表
   ```bash
   GET /api/stats
   ```

2. 匯出中獎名單
   ```bash
   GET /api/draw/records
   ```

---

## 🎯 系統優勢

1. **簡單穩定** - 純 REST API，不需要維護 WebSocket 連線
2. **容易調試** - 所有操作都有完整的請求/回應記錄
3. **易於部署** - 不需要考慮 WebSocket 的反向代理設定
4. **輪詢機制** - 大螢幕每 2-3 秒更新一次，延遲可接受
5. **批次抽獎** - 一次可以抽 1-100 人，效率高

---

## 📝 package.json 依賴清理

已移除的依賴：
- ❌ `socket.io` - 不再需要

保留的核心依賴：
- ✅ `express` - Web 框架
- ✅ `@prisma/client` - 資料庫 ORM
- ✅ `@prisma/adapter-better-sqlite3` - SQLite adapter
- ✅ `cors` - CORS 支援
- ✅ `dotenv` - 環境變數

---

**最後更新：** 2026-01-18
**版本：** 3.0.0（簡化版 - 純 REST API）
