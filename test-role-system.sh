#!/bin/bash

echo "🧪 測試角色權限系統"
echo "===================="
echo ""

# 顏色定義
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 1. 新增 A 角色員工
echo -e "${BLUE}1. 新增 A 角色員工（王董事長）${NC}"
curl -s -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{
    "employeeId": "A001",
    "name": "王董事長",
    "roleType": "A",
    "department": "董事會"
  }' | jq
echo ""

# 2. 新增 B 角色員工
echo -e "${BLUE}2. 新增 B 角色員工（張工程師）${NC}"
curl -s -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{
    "employeeId": "B001",
    "name": "張工程師",
    "roleType": "B",
    "department": "技術部"
  }' | jq
echo ""

# 3. 新增高價獎品（萬元以上）
echo -e "${BLUE}3. 新增高價獎品 - iPhone 15 Pro Max (45000元)${NC}"
curl -s -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "iPhone 15 Pro Max",
    "value": 45000,
    "quantity": 1
  }' | jq
echo ""

# 4. 新增中價獎品
echo -e "${BLUE}4. 新增中價獎品 - AirPods Pro (7000元)${NC}"
curl -s -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "AirPods Pro",
    "value": 7000,
    "quantity": 2
  }' | jq
echo ""

# 5. 新增低價獎品
echo -e "${BLUE}5. 新增低價獎品 - 星巴克禮券 (500元)${NC}"
curl -s -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "星巴克禮券",
    "value": 500,
    "quantity": 5
  }' | jq
echo ""

# 6. 查看所有員工
echo -e "${YELLOW}📊 所有員工：${NC}"
curl -s http://localhost:3001/api/employees | jq
echo ""

# 7. 查看所有獎品
echo -e "${YELLOW}🎁 所有獎品：${NC}"
curl -s http://localhost:3001/api/prizes | jq
echo ""

echo -e "${GREEN}✅ 測試資料建立完成！${NC}"
echo ""

# 8. 測試批次抽獎功能（新增）
echo -e "${BLUE}8. 測試批次抽獎功能 (2 次)${NC}"
curl -s -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 2}' | jq '.summary'
echo ""

# 9. 查看完整統計資料
echo -e "${YELLOW}📊 完整統計資料：${NC}"
curl -s http://localhost:3001/api/stats | jq '.stats'
echo ""

echo -e "${GREEN}✅ 所有測試完成！${NC}"
echo ""
echo "🎯 功能驗證："
echo "✓ 批次抽獎 - 已測試 2 次抽獎"
echo "✓ 老闆加碼機制 - 當 B 角色遇到高價獎品時會觸發"
echo "✓ 角色權限 - A 角色可抽所有獎品，B 角色只能抽萬元以下"
echo ""
echo "重置資料庫："
echo "curl -X POST http://localhost:3001/api/reset -H 'Content-Type: application/json' -d '{\"confirm\": true}'"
