# 角色權限系統說明

## 📋 系統設計

### 角色定義

- **A 角色**：可以抽所有獎品（包含萬元以上的高價獎品）
- **B 角色**：只能抽萬元以下的獎品

### 資料建立方式：**方案 A（預先建立）** ✅

**原因：**
1. ✅ 安全性更好 - 由管理員控制員工資料
2. ✅ 可以預先驗證資料正確性
3. ✅ 參加者操作簡單 - 只需輸入員工編號
4. ✅ 可以統計有多少人參加、誰還沒抽獎

## 🔄 完整流程

### 1. 管理員預先建立員工資料

使用批次匯入 API：

```bash
curl -X POST http://localhost:3001/api/employees/bulk \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      {
        "employeeId": "A001",
        "name": "王董事長",
        "roleType": "A",
        "department": "董事會"
      },
      {
        "employeeId": "A002",
        "name": "李總經理",
        "roleType": "A",
        "department": "管理部"
      },
      {
        "employeeId": "B001",
        "name": "張工程師",
        "roleType": "B",
        "department": "技術部"
      },
      {
        "employeeId": "B002",
        "name": "陳設計師",
        "roleType": "B",
        "department": "設計部"
      }
    ]
  }'
```

或使用 Prisma Studio 手動新增（推薦測試時使用）：

```bash
npm run prisma:studio
```

在瀏覽器開啟 `http://localhost:5555`，新增員工資料。

### 2. 管理員設定獎品

新增獎品時，價值決定了誰可以抽：

```bash
# 高價獎品（萬元以上）- 只有 A 角色可抽
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "iPhone 15 Pro Max",
    "value": 45000,
    "quantity": 2,
    "imageUrl": "https://example.com/iphone.jpg"
  }'

# 中價獎品（萬元以下）- A 和 B 都可以抽
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "AirPods Pro",
    "value": 7000,
    "quantity": 5,
    "imageUrl": "https://example.com/airpods.jpg"
  }'

# 低價獎品（萬元以下）- A 和 B 都可以抽
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "星巴克禮券",
    "value": 500,
    "quantity": 10,
    "imageUrl": "https://example.com/starbucks.jpg"
  }'
```

### 3. 參加者加入抽獎

參加者**只需要輸入員工編號**：

```javascript
// 前端程式碼
socket.emit('join', {
  employeeId: 'A001'  // 只需要員工編號！
});

// 後端會自動：
// 1. 驗證員工編號是否存在
// 2. 取得員工的姓名、角色等資訊
// 3. 檢查是否已經中過獎
```

### 4. 系統自動根據角色過濾獎品

當主持人觸發抽獎時：

```javascript
socket.emit('hostDraw');
```

**後端自動處理：**

1. 隨機選出一位尚未中獎的員工
2. **根據員工的角色決定可抽哪些獎品**
   - A 角色 → 所有獎品（包含萬元以上）
   - B 角色 → 只有萬元以下的獎品
3. 從可用獎品中隨機選出一個
4. 建立中獎記錄

## 📊 資料結構

### Employee（員工表）

```typescript
{
  id: number;           // 自動編號
  employeeId: string;   // 員工編號（唯一）
  name: string;         // 姓名
  roleType: string;     // 角色類型："A" 或 "B"
  department: string;   // 部門（可選）
  createdAt: Date;      // 建立時間
}
```

### Prize（獎品表）

```typescript
{
  id: number;           // 自動編號
  name: string;         // 獎品名稱
  value: number;        // 獎品價值（決定誰可以抽）
  quantity: number;     // 總數量
  remaining: number;    // 剩餘數量
  imageUrl: string;     // 圖片網址（可選）
  createdAt: Date;      // 建立時間
}
```

**重要：** `value` 欄位決定了誰可以抽這個獎品：
- `value >= 10000` → 只有 A 角色可抽
- `value < 10000` → A 和 B 角色都可以抽

## 🔒 安全性

### 後端驗證

系統在後端自動驗證：

1. ✅ 員工編號是否存在於資料庫
2. ✅ 員工是否已經中過獎
3. ✅ 根據員工角色過濾可抽的獎品
4. ✅ 獎品是否還有剩餘

### 無法被前端繞過

參加者**無法**：
- ❌ 修改自己的角色
- ❌ 選擇不符合自己角色的獎品
- ❌ 重複中獎
- ❌ 冒用他人身份

所有驗證都在**後端**完成，前端只負責顯示。

## 💡 使用範例

### 情境 1：A 角色員工抽獎

```
1. 王董事長（A001, A角色）輸入員工編號
2. 系統驗證：✓ 員工存在，✓ 未中獎，✓ 角色為 A
3. 主持人按下抽獎
4. 系統選擇獎品：可以從所有獎品中選（包含 iPhone 45000元）
5. 抽中「iPhone 15 Pro Max」
```

### 情境 2：B 角色員工抽獎

```
1. 張工程師（B001, B角色）輸入員工編號
2. 系統驗證：✓ 員工存在，✓ 未中獎，✓ 角色為 B
3. 主持人按下抽獎
4. 系統選擇獎品：只能從萬元以下的獎品中選
   ✓ AirPods Pro (7000元)
   ✓ 星巴克禮券 (500元)
   ✗ iPhone (45000元) - 超過萬元，不符合資格
5. 抽中「AirPods Pro」
```

## 🧪 測試步驟

### 1. 執行資料庫遷移

```bash
npm run prisma:migrate
```

### 2. 準備測試資料

```bash
# 新增 A 角色員工
curl -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{
    "employeeId": "A001",
    "name": "王董事長",
    "roleType": "A",
    "department": "董事會"
  }'

# 新增 B 角色員工
curl -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{
    "employeeId": "B001",
    "name": "張工程師",
    "roleType": "B",
    "department": "技術部"
  }'

# 新增高價獎品（萬元以上）
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "iPhone 15 Pro Max",
    "value": 45000,
    "quantity": 1
  }'

# 新增低價獎品（萬元以下）
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "星巴克禮券",
    "value": 500,
    "quantity": 5
  }'
```

### 3. 測試 A 角色抽獎

```javascript
// A 角色員工連線
socket.emit('join', { employeeId: 'A001' });

// 主持人觸發抽獎
socket.emit('hostDraw');

// 預期結果：可能抽中 iPhone 或星巴克禮券
```

### 4. 測試 B 角色抽獎

```javascript
// B 角色員工連線
socket.emit('join', { employeeId: 'B001' });

// 主持人觸發抽獎
socket.emit('hostDraw');

// 預期結果：只能抽中星巴克禮券（iPhone 超過萬元）
```

## 📝 注意事項

1. **roleType 欄位必須是 "A" 或 "B"**
   - 請確保匯入員工資料時使用正確的大寫字母

2. **萬元界線**
   - 系統以 10000 元為界線
   - `value >= 10000` 的獎品只有 A 角色可抽
   - `value < 10000` 的獎品所有人都可以抽

3. **前端不需要處理角色邏輯**
   - 前端只需要讓使用者輸入員工編號
   - 所有角色驗證和獎品過濾都在後端自動處理

4. **批次匯入建議**
   - 建議使用 Excel 或 CSV 準備員工資料
   - 轉換成 JSON 格式後使用批次匯入 API
   - 可以使用線上工具：https://www.convertcsv.com/csv-to-json.htm

## 🎯 總結

**這個設計的優點：**

1. ✅ **安全** - 所有驗證在後端，無法繞過
2. ✅ **簡單** - 參加者只需輸入員工編號
3. ✅ **彈性** - 可以輕鬆調整角色權限和獎品價值
4. ✅ **公平** - 系統自動處理，主持人無法作弊
5. ✅ **完整** - 可以統計誰參加了、誰還沒抽

**下一步：**

1. 執行資料庫遷移：`npm run prisma:migrate`
2. 匯入員工資料
3. 設定獎品
4. 開始測試！

如有任何問題，請參考 [API_GUIDE.md](./API_GUIDE.md) 或 [QUICK_TEST.md](./QUICK_TEST.md)。
