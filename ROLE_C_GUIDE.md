# C 角色（不可抽獎）使用指南

## 🎯 完整角色系統

| 角色 | 抽獎權限 | 適用對象 | 範例 |
|------|---------|---------|------|
| **A** | 可抽所有獎品（包含萬元以上）| 主管、董事、高階人員 | 董事長、總經理 |
| **B** | 僅可抽萬元以下獎品 | 一般員工 | 工程師、設計師、業務 |
| **C** | **不可抽獎** | 來賓、廠商、協力廠商 | 外部廠商、工讀生、臨時人員 |

---

## ✅ 已完成的修改

### 1. drawService.ts
✅ `getAvailableEmployees()` 自動排除 C 角色

### 2. index.ts
✅ 允許建立 C 角色員工
✅ 統計 API 加入 roleC 數量

### 3. 資料表
✅ **不需要修改**！現有的 `roleType` 欄位可以直接使用

---

## 📝 使用範例

### 新增 C 角色員工

```bash
# 單一新增
curl -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{
    "employeeId": "C001",
    "name": "王廠商",
    "roleType": "C",
    "department": "外部廠商"
  }'

# 批次匯入（混合 A/B/C 角色）
curl -X POST http://localhost:3001/api/employees/batch \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      {"employeeId": "A001", "name": "張董事長", "roleType": "A", "department": "董事會"},
      {"employeeId": "B001", "name": "李工程師", "roleType": "B", "department": "技術部"},
      {"employeeId": "C001", "name": "王廠商", "roleType": "C", "department": "外部廠商"},
      {"employeeId": "C002", "name": "陳來賓", "roleType": "C", "department": "貴賓"}
    ]
  }'
```

---

## 🎲 抽獎行為

### C 角色如何被處理？

**情境 1：批次抽獎**
```
假設有 5 位員工：
- A001（A 角色）✅ 可能被選中
- B001（B 角色）✅ 可能被選中
- B002（B 角色）✅ 可能被選中
- C001（C 角色）❌ 絕對不會被選中
- C002（C 角色）❌ 絕對不會被選中

執行批次抽獎 10 次：
→ 系統只會從 A001, B001, B002 中隨機選擇
→ C001, C002 完全被忽略
```

**情境 2：所有可抽獎員工都抽過了**
```
假設：
- A001（已抽過）
- B001（已抽過）
- B002（已抽過）
- C001（C 角色，不可抽）
- C002（C 角色，不可抽）

執行批次抽獎：
→ 回傳 { "stopped": true, "stopReason": "all_drawn" }
→ 不會選到 C001 或 C002
```

---

## 📊 統計資料

### GET /api/stats 回應範例

```json
{
  "success": true,
  "stats": {
    "employees": {
      "total": 250,
      "drawn": 50,
      "undrawn": 200,
      "roleA": 80,
      "roleB": 150,
      "roleC": 20    // ← 新增 C 角色統計
    },
    "prizes": {
      "total": 100,
      "remaining": 50,
      "totalValue": 1000000,
      "distributedValue": 500000
    }
  }
}
```

**說明：**
- `total`: 250 人（包含 A、B、C）
- `drawn`: 50 人（只有 A、B 可能中獎）
- `undrawn`: 200 人（包含尚未抽的 A、B，以及所有 C）
- `roleC`: 20 人（C 角色永遠不會被抽中）

---

## 🧪 測試 C 角色功能

### 測試腳本

```bash
# 1. 新增混合角色的員工
curl -X POST http://localhost:3001/api/employees/batch \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      {"employeeId": "A001", "name": "王董事長", "roleType": "A"},
      {"employeeId": "B001", "name": "李工程師", "roleType": "B"},
      {"employeeId": "C001", "name": "陳廠商", "roleType": "C"}
    ]
  }'

# 2. 新增獎品
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "測試獎品", "value": 1000, "quantity": 10}'

# 3. 批次抽獎 5 次
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 5}'

# 4. 檢查結果
curl http://localhost:3001/api/draw/records | jq '.records[].employee.name'
```

**預期結果：**
- 只會看到 A001（王董事長）或 B001（李工程師）中獎
- **不會**看到 C001（陳廠商）中獎

### 驗證 C 角色被排除

```bash
# 查詢所有員工
curl http://localhost:3001/api/employees | jq '.employees[] | {name, roleType, hasDrawn}'
```

**預期輸出：**
```json
[
  {"name": "王董事長", "roleType": "A", "hasDrawn": true},
  {"name": "李工程師", "roleType": "B", "hasDrawn": true},
  {"name": "陳廠商", "roleType": "C", "hasDrawn": false}  ← 永遠是 false
]
```

---

## ⚠️ 重要說明

### 1. C 角色不會被計入「可抽獎人數」

當統計顯示：
```
"undrawn": 200
```

這 200 人包含：
- 尚未抽獎的 A、B 角色 ✅ 可以被抽中
- 所有 C 角色 ❌ 永遠不會被抽中

如果想知道「實際還有多少人可以抽」，可以計算：
```
實際可抽人數 = total - drawn - roleC
            = 250 - 50 - 20
            = 180 人
```

### 2. C 角色可以匯入但不會被抽中

**使用情境：**
- 公司要統計所有參加春酒的人（包含來賓）
- 但只有正式員工可以抽獎
- C 角色用於記錄來賓名單

### 3. C 角色可以隨時轉為 A 或 B

如果臨時決定讓某位來賓也可以抽獎：

```bash
# 將 C001 從 C 角色改為 B 角色
# （需要先實作 PUT /api/employees/:id，目前尚未實作）
```

---

## 💡 建議的使用方式

### 情境 1：公司春酒（只有員工可抽）
```
A 角色：主管（30 人）
B 角色：一般員工（200 人）
C 角色：外部廠商、來賓（20 人）

→ 只有 230 人可以抽獎
→ C 角色純粹記錄出席
```

### 情境 2：尾牙（所有人都可抽）
```
A 角色：主管（30 人）
B 角色：一般員工（200 人）
C 角色：0 人（不使用）

→ 全部 230 人都可以抽獎
```

### 情境 3：區分正職與約聘
```
A 角色：高階主管（30 人）
B 角色：正職員工（150 人）
C 角色：約聘、工讀生（70 人）

→ 只有正職可以抽獎
```

---

## 🎯 總結

### ✅ 優點
- 不需要修改資料表
- 實作簡單（只是過濾條件）
- 彈性使用（可以選擇是否使用 C 角色）

### 🔑 關鍵點
1. C 角色員工**可以匯入**到系統
2. C 角色員工**永遠不會**被抽中
3. 批次抽獎會**自動跳過** C 角色
4. 統計資料會**顯示** C 角色人數

### 📝 需要前端配合
- 員工管理頁面：支援選擇 A/B/C 三種角色
- 可以用顏色或標籤區分（例如 C 角色顯示灰色）
- 清楚標示「C 角色不可抽獎」

---

**最後更新：** 2026-01-18
**版本：** 5.0.0（支援 C 角色）
