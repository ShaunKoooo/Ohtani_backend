#!/bin/bash

echo "🧪 測試簡化版抽獎系統"
echo "======================="
echo ""

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

# 1. 檢查伺服器是否運行
echo -e "${BLUE}1. 檢查伺服器狀態${NC}"
curl -s http://localhost:3001/health | jq
echo ""

# 2. 批次匯入員工
echo -e "${BLUE}2. 批次匯入 5 位員工（2位A角色，3位B角色）${NC}"
curl -s -X POST http://localhost:3001/api/employees/batch \
  -H "Content-Type: application/json" \
  -d '{
    "employees": [
      {"employeeId": "A001", "name": "王董事長", "roleType": "A", "department": "董事會"},
      {"employeeId": "A002", "name": "李總經理", "roleType": "A", "department": "管理部"},
      {"employeeId": "B001", "name": "張工程師", "roleType": "B", "department": "技術部"},
      {"employeeId": "B002", "name": "陳設計師", "roleType": "B", "department": "設計部"},
      {"employeeId": "B003", "name": "林業務", "roleType": "B", "department": "業務部"}
    ]
  }' | jq
echo ""

# 3. 新增獎品
echo -e "${BLUE}3. 新增獎品（高、中、低價位）${NC}"

echo "  - iPhone 15 Pro (35000元, 2個)"
curl -s -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "iPhone 15 Pro", "value": 35000, "quantity": 2}' | jq -c '{success, prize: .prize.name}'

echo "  - AirPods Pro (7000元, 3個)"
curl -s -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "AirPods Pro", "value": 7000, "quantity": 3}' | jq -c '{success, prize: .prize.name}'

echo "  - 星巴克禮券 (1000元, 10個)"
curl -s -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "星巴克禮券", "value": 1000, "quantity": 10}' | jq -c '{success, prize: .prize.name}'
echo ""

# 4. 查看所有員工
echo -e "${YELLOW}📋 所有員工：${NC}"
curl -s http://localhost:3001/api/employees | jq '.employees[] | {employeeId, name, roleType, hasDrawn}'
echo ""

# 5. 查看所有獎品
echo -e "${YELLOW}🎁 所有獎品：${NC}"
curl -s http://localhost:3001/api/prizes | jq '.prizes[] | {id, name, value, quantity, remaining}'
echo ""

# 6. 測試批次抽獎（不指定獎品，隨機抽）
echo -e "${BLUE}6. 測試隨機批次抽獎 (3次)${NC}"
curl -s -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 3}' | jq '{summary, results: [.results[] | {success, employee: .employee.name, prize: .prize.name, message}]}'
echo ""

# 7. 查詢獎品 ID
echo -e "${BLUE}7. 查詢星巴克禮券的 ID${NC}"
PRIZE_ID=$(curl -s http://localhost:3001/api/prizes | jq '.prizes[] | select(.name == "星巴克禮券") | .id')
echo "星巴克禮券 ID: $PRIZE_ID"
echo ""

# 8. 測試指定獎品的批次抽獎
if [ -n "$PRIZE_ID" ]; then
  echo -e "${BLUE}8. 測試批次抽獎 (抽 2 個星巴克禮券)${NC}"
  curl -s -X POST http://localhost:3001/api/draw/batch \
    -H "Content-Type: application/json" \
    -d "{\"count\": 2, \"prizeId\": $PRIZE_ID}" | jq '{summary, results: [.results[] | {success, employee: .employee.name, prize: .prize.name}]}'
  echo ""
fi

# 9. 查看最新中獎者（大螢幕顯示用）
echo -e "${YELLOW}📺 最新 5 位中獎者（大螢幕顯示）：${NC}"
curl -s "http://localhost:3001/api/draw/latest?limit=5" | jq '.records[] | {name: .employee.name, employeeId: .employee.id, prize: .prize.name, value: .prize.value}'
echo ""

# 10. 查看完整統計
echo -e "${YELLOW}📊 完整統計資料：${NC}"
curl -s http://localhost:3001/api/stats | jq '.stats'
echo ""

echo -e "${GREEN}✅ 測試完成！${NC}"
echo ""
echo "🎯 已測試功能："
echo "  ✓ 批次匯入員工"
echo "  ✓ 新增獎品"
echo "  ✓ 隨機批次抽獎"
echo "  ✓ 指定獎品批次抽獎"
echo "  ✓ 查詢最新中獎者（大螢幕用）"
echo "  ✓ 統計資料"
echo ""
echo "🗑️  重置資料庫："
echo "  curl -X POST http://localhost:3001/api/reset -H 'Content-Type: application/json' -d '{\"confirm\": true}'"
echo ""
echo "🔄 完全重新開始（刪除所有資料）："
echo "  npx prisma migrate reset --skip-seed"
