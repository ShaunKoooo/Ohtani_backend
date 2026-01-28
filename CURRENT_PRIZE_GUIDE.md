# 當前獎項顯示功能使用指南

## 🎯 功能說明

主持人可以選擇當前要抽的獎項，大螢幕會顯示當前獎項資訊，然後執行批次抽獎。

---

## 📋 完整流程

### 1. 主持人選擇獎項（後台操作）

```bash
# 主持人選擇要抽「星巴克禮券 (1000元)」
# 假設該獎品的 ID 是 3

curl -X POST http://localhost:3001/api/lottery/set-current-prize \
  -H "Content-Type: application/json" \
  -d '{"prizeId": 3}'
```

**回應：**
```json
{
  "success": true,
  "message": "已設定當前獎項: 星巴克禮券",
  "currentPrize": {
    "id": 3,
    "name": "星巴克禮券",
    "value": 1000,
    "quantity": 10,
    "remaining": 10,
    "imageUrl": null
  }
}
```

---

### 2. 大螢幕顯示當前獎項（輪詢）

```bash
# 大螢幕每 1-2 秒輪詢一次
curl http://localhost:3001/api/lottery/current-prize
```

**回應：**
```json
{
  "success": true,
  "currentPrize": {
    "id": 3,
    "name": "星巴克禮券",
    "value": 1000,
    "quantity": 10,
    "remaining": 10,
    "imageUrl": null
  },
  "isActive": true
}
```

**大螢幕顯示：**
```
┌───────────────────────────────────┐
│                                   │
│      即將抽出獎品                  │
│                                   │
│      星巴克禮券                    │
│      價值：NT$ 1,000              │
│      剩餘數量：10                  │
│                                   │
│      [獎品圖片]                   │
│                                   │
└───────────────────────────────────┘
```

---

### 3. 主持人執行批次抽獎

```bash
# 方式 1：使用當前設定的獎項（推薦）
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 10}'

# 方式 2：明確指定獎項 ID
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 10, "prizeId": 3}'
```

**說明：**
- 如果沒有指定 `prizeId`，系統會自動使用當前設定的獎項
- 這樣主持人不需要每次都輸入獎項 ID

---

### 4. 大螢幕顯示中獎者（輪詢）

```bash
# 每 1-2 秒輪詢最新中獎者
curl http://localhost:3001/api/draw/latest?limit=1
```

**大螢幕顯示：**
```
┌───────────────────────────────────┐
│                                   │
│      🎉 恭喜中獎 🎉               │
│                                   │
│      王董事長 (A001)              │
│                                   │
│      獎品：星巴克禮券              │
│      價值：NT$ 1,000              │
│                                   │
└───────────────────────────────────┘
```

---

### 5. 獎項抽完後自動清除

當獎品的 `remaining` 變成 0 時，系統會**自動清除**當前獎項。

**主持人需要：**
1. 選擇下一個要抽的獎項
2. 重複步驟 1

---

## 🖥️ 前端實作範例

### 後台 - 主持人控制台

```typescript
// 1. 選擇獎項
async function selectPrize(prizeId: number) {
  const response = await fetch('http://localhost:3001/api/lottery/set-current-prize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prizeId })
  });

  const data = await response.json();

  if (data.success) {
    alert(`已設定當前獎項: ${data.currentPrize.name}`);
  } else {
    if (data.error === '該獎品已抽完') {
      alert('這個獎品已經抽完了，請選擇其他獎品');
    } else {
      alert(data.error);
    }
  }
}

// 2. 執行批次抽獎（使用當前設定的獎項）
async function batchDraw(count: number) {
  const response = await fetch('http://localhost:3001/api/draw/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count })  // 不需要 prizeId，會自動使用當前獎項
  });

  const data = await response.json();

  if (data.success) {
    alert(`抽獎完成！成功: ${data.summary.succeeded}, 失敗: ${data.summary.failed}`);
  }
}
```

**React 範例：**
```tsx
function HostControl() {
  const [prizes, setPrizes] = useState([]);
  const [currentPrize, setCurrentPrize] = useState(null);
  const [drawCount, setDrawCount] = useState(10);

  // 取得獎品列表
  useEffect(() => {
    fetch('http://localhost:3001/api/prizes')
      .then(res => res.json())
      .then(data => setPrizes(data.prizes));
  }, []);

  // 選擇獎項
  const handleSelectPrize = async (prizeId) => {
    const res = await fetch('http://localhost:3001/api/lottery/set-current-prize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prizeId })
    });

    const data = await res.json();
    if (data.success) {
      setCurrentPrize(data.currentPrize);
    } else {
      alert(data.error);
    }
  };

  // 執行抽獎
  const handleDraw = async () => {
    if (!currentPrize) {
      alert('請先選擇獎項');
      return;
    }

    const res = await fetch('http://localhost:3001/api/draw/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: drawCount })
    });

    const data = await res.json();
    alert(`抽獎完成！成功: ${data.summary.succeeded}`);

    // 重新取得獎品列表（更新剩餘數量）
    const prizesRes = await fetch('http://localhost:3001/api/prizes');
    const prizesData = await prizesRes.json();
    setPrizes(prizesData.prizes);

    // 檢查當前獎項是否抽完
    const updatedPrize = prizesData.prizes.find(p => p.id === currentPrize.id);
    if (!updatedPrize || updatedPrize.remaining === 0) {
      setCurrentPrize(null);  // 清除當前獎項
    }
  };

  return (
    <div>
      <h2>選擇要抽的獎項</h2>
      <select onChange={(e) => handleSelectPrize(parseInt(e.target.value))}>
        <option value="">請選擇...</option>
        {prizes
          .filter(p => p.remaining > 0)  // 只顯示還有剩的獎品
          .map(prize => (
            <option key={prize.id} value={prize.id}>
              {prize.name} (NT$ {prize.value}) - 剩餘 {prize.remaining} 個
            </option>
          ))}
      </select>

      {currentPrize && (
        <div>
          <h3>當前獎項: {currentPrize.name}</h3>
          <p>價值: NT$ {currentPrize.value}</p>
          <p>剩餘: {currentPrize.remaining} 個</p>

          <input
            type="number"
            value={drawCount}
            onChange={(e) => setDrawCount(parseInt(e.target.value))}
            min="1"
            max="100"
          />

          <button onClick={handleDraw}>
            開始抽獎 ({drawCount} 次)
          </button>
        </div>
      )}
    </div>
  );
}
```

---

### 大螢幕 - 顯示當前獎項和中獎者

```tsx
function BigScreen() {
  const [currentPrize, setCurrentPrize] = useState(null);
  const [latestWinners, setLatestWinners] = useState([]);

  useEffect(() => {
    // 輪詢當前獎項
    const prizeInterval = setInterval(async () => {
      const res = await fetch('http://localhost:3001/api/lottery/current-prize');
      const data = await res.json();
      setCurrentPrize(data.currentPrize);
    }, 1000);

    // 輪詢最新中獎者
    const winnersInterval = setInterval(async () => {
      const res = await fetch('http://localhost:3001/api/draw/latest?limit=5');
      const data = await res.json();
      setLatestWinners(data.records);
    }, 2000);

    return () => {
      clearInterval(prizeInterval);
      clearInterval(winnersInterval);
    };
  }, []);

  return (
    <div className="big-screen">
      {/* 顯示當前要抽的獎項 */}
      {currentPrize && (
        <div className="current-prize">
          <h1>即將抽出</h1>
          <h2>{currentPrize.name}</h2>
          <p>價值：NT$ {currentPrize.value.toLocaleString()}</p>
          <p>剩餘：{currentPrize.remaining} 個</p>
          {currentPrize.imageUrl && <img src={currentPrize.imageUrl} />}
        </div>
      )}

      {/* 顯示最新中獎者 */}
      <div className="winners">
        <h2>最新中獎者</h2>
        {latestWinners.map(winner => (
          <div key={winner.id} className="winner-card">
            <h3>{winner.employee.name}</h3>
            <p>員工編號：{winner.employee.id}</p>
            <p>獎品：{winner.prize.name}</p>
            <p>價值：NT$ {winner.prize.value.toLocaleString()}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
```

---

## 🧪 完整測試流程

### 1. 準備資料

```bash
# 啟動伺服器
npm run dev

# 匯入員工
curl -X POST http://localhost:3001/api/employees/batch \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      {"employeeId": "A001", "name": "王董事長", "roleType": "A"},
      {"employeeId": "B001", "name": "張工程師", "roleType": "B"}
    ]
  }'

# 新增獎品
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "星巴克禮券", "value": 1000, "quantity": 10}'

curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "iPhone 15", "value": 35000, "quantity": 2}'
```

### 2. 測試設定當前獎項

```bash
# 查詢獎品 ID
curl http://localhost:3001/api/prizes | jq '.prizes[] | {id, name, remaining}'

# 假設星巴克禮券的 ID 是 1
# 設定為當前獎項
curl -X POST http://localhost:3001/api/lottery/set-current-prize \
  -H "Content-Type: application/json" \
  -d '{"prizeId": 1}'
```

### 3. 測試大螢幕查詢

```bash
# 模擬大螢幕輪詢
curl http://localhost:3001/api/lottery/current-prize | jq
```

### 4. 測試批次抽獎

```bash
# 抽 10 次（會自動使用當前設定的獎項）
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 10}'
```

### 5. 驗證獎項抽完後自動清除

```bash
# 如果星巴克禮券剩 10 個，抽完 10 次後
# 再次查詢當前獎項
curl http://localhost:3001/api/lottery/current-prize | jq
```

**預期結果：**
```json
{
  "success": true,
  "currentPrize": null,
  "message": "尚未設定當前獎項"
}
```

### 6. 測試已抽完的獎品無法被選擇

```bash
# 嘗試設定已抽完的獎品
curl -X POST http://localhost:3001/api/lottery/set-current-prize \
  -H "Content-Type: application/json" \
  -d '{"prizeId": 1}'
```

**預期回應：**
```json
{
  "success": false,
  "error": "該獎品已抽完"
}
```

---

## 🎨 UI 設計建議

### 後台 - 獎項選擇器

```
┌─────────────────────────────────────────┐
│  選擇要抽的獎項                          │
├─────────────────────────────────────────┤
│  ○ iPhone 15 Pro (35000元) - 剩餘 2 個   │
│  ○ AirPods Pro (7000元) - 剩餘 5 個      │
│  ● 星巴克禮券 (1000元) - 剩餘 10 個      │ ← 當前選擇
│  ○ 統一禮券 (500元) - 剩餘 20 個         │
│  ✕ 麥當勞禮券 (300元) - 已抽完           │ ← 無法選擇
├─────────────────────────────────────────┤
│  抽獎人數：[ 10 ]                        │
│                                         │
│  [ 開始批次抽獎 ]                        │
└─────────────────────────────────────────┘
```

**關鍵點：**
- ✅ 剩餘 > 0 的獎品：可以選擇
- ❌ 剩餘 = 0 的獎品：灰色顯示，無法選擇
- ✅ 顯示剩餘數量，讓主持人知道還能抽幾次

---

### 大螢幕 - 雙區顯示

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│  【左側：當前獎項】          【右側：最新中獎者】        │
│                                                         │
│  即將抽出                     🎉 恭喜中獎               │
│                                                         │
│  星巴克禮券                   王董事長 (A001)           │
│  NT$ 1,000                   星巴克禮券                 │
│  剩餘 7 個                    NT$ 1,000                │
│                                                         │
│  [獎品圖片]                   [動畫效果]                │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## 📝 API 端點總覽

### 當前獎項管理

| 端點 | 方法 | 用途 | 使用者 |
|------|------|------|--------|
| `/api/lottery/set-current-prize` | POST | 設定當前獎項 | 主持人 |
| `/api/lottery/current-prize` | GET | 查詢當前獎項 | 大螢幕 |
| `/api/lottery/clear-current-prize` | POST | 清除當前獎項 | 主持人（可選）|

### 獎項自動清除機制

**觸發條件：**
當批次抽獎時，如果獎品的 `remaining` 變成 0，系統會自動清除當前獎項。

**主持人看到：**
- 後台顯示「當前獎項已清除」
- 需要重新選擇下一個獎項

**大螢幕看到：**
- 當前獎項區域顯示「尚未設定當前獎項」或空白

---

## 🎯 使用情境範例

### 情境：依序抽出不同價位的獎品

```
活動流程：
1. 先抽低價獎品（暖場）
   → 主持人選擇「星巴克禮券 (1000元)」
   → 批次抽 20 次

2. 再抽中價獎品
   → 主持人選擇「AirPods Pro (7000元)」
   → 批次抽 10 次

3. 最後抽高價獎品（高潮）
   → 主持人選擇「iPhone 15 Pro (35000元)」
   → 批次抽 5 次

4. 結束
   → 查看統計資料
   → 匯出中獎名單
```

**後台操作：**
```typescript
// 第一輪
await selectPrize(3);     // 星巴克禮券
await batchDraw(20);

// 第二輪
await selectPrize(2);     // AirPods Pro
await batchDraw(10);

// 第三輪
await selectPrize(1);     // iPhone 15 Pro
await batchDraw(5);
```

---

## ⚠️ 注意事項

### 1. 獎品抽完後

✅ **系統會自動清除當前獎項**
- 主持人需要重新選擇下一個獎品
- 後台會即時更新獎品列表的剩餘數量

❌ **已抽完的獎品無法被選擇**
- API 會回傳錯誤：`該獎品已抽完`
- 前端應該過濾掉 `remaining === 0` 的獎品

### 2. 大螢幕輪詢頻率

**推薦：**
- 當前獎項：每 1 秒輪詢一次
- 最新中獎者：每 2 秒輪詢一次

**不要太頻繁：**
- 避免每 100ms 輪詢（會造成伺服器負擔）
- 1-3 秒的延遲是可接受的

### 3. 併發安全

系統使用 Prisma Transaction 確保：
- ✅ 同時抽獎時不會超抽
- ✅ 獎品數量正確遞減
- ✅ 不會有兩個人抽到同一個獎品

---

## 🚀 快速上手

### 主持人使用流程

1. 打開後台，查看獎品列表
2. 點選要抽的獎品（例如：星巴克禮券）
3. 輸入要抽幾個（例如：10）
4. 按下「開始抽獎」
5. 大螢幕會自動顯示中獎者
6. 該獎品抽完後，系統自動清除
7. 重複步驟 2-6，選擇下一個獎品

### 大螢幕顯示流程

1. 打開大螢幕頁面
2. 自動輪詢顯示：
   - 左側：當前要抽的獎項
   - 右側：最新中獎者
3. 無需任何操作，全自動更新

---

**最後更新：** 2026-01-18
**版本：** 4.0.0
