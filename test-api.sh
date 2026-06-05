#!/bin/bash

BASE_URL="http://localhost:3000"

echo "========================================"
echo "  公路运输企业成本核算系统 - API 测试"
echo "========================================"
echo ""

echo "1. 测试首页接口"
echo "-------------------------"
curl -s "$BASE_URL/" | python3 -m json.tool
echo ""

echo "2. 测试车辆列表"
echo "-------------------------"
curl -s "$BASE_URL/api/vehicles" | python3 -m json.tool | head -30
echo ""

echo "3. 测试司机列表"
echo "-------------------------"
curl -s "$BASE_URL/api/drivers" | python3 -m json.tool | head -30
echo ""

echo "4. 测试成本单价列表"
echo "-------------------------"
curl -s "$BASE_URL/api/cost-prices" | python3 -m json.tool
echo ""

echo "5. 测试油价趋势"
echo "-------------------------"
curl -s "$BASE_URL/api/cost-prices/trend" | python3 -m json.tool
echo ""

echo "6. 测试运输单列表（前5条）"
echo "-------------------------"
curl -s "$BASE_URL/api/transport-orders?pageSize=5" | python3 -m json.tool | head -50
echo ""

echo "7. 测试亏本趟次"
echo "-------------------------"
curl -s "$BASE_URL/api/transport-orders/loss?month=2026-05" | python3 -m json.tool | head -60
echo ""

echo "8. 测试首页概览（2026-05）"
echo "-------------------------"
curl -s "$BASE_URL/api/reports/dashboard?month=2026-05" | python3 -m json.tool
echo ""

echo "9. 测试月度汇总（2026-05）"
echo "-------------------------"
curl -s "$BASE_URL/api/reports/monthly-summary?month=2026-05" | python3 -m json.tool
echo ""

echo "10. 测试车辆报表（2026-05）"
echo "-------------------------"
curl -s "$BASE_URL/api/reports/vehicle?month=2026-05" | python3 -m json.tool | head -60
echo ""

echo "11. 测试线路报表（2026-05）"
echo "-------------------------"
curl -s "$BASE_URL/api/reports/route?month=2026-05" | python3 -m json.tool | head -80
echo ""

echo "12. 测试成本分析（2026-05）"
echo "-------------------------"
curl -s "$BASE_URL/api/reports/cost-analysis?month=2026-05" | python3 -m json.tool
echo ""

echo "13. 测试成本趋势（近3个月）"
echo "-------------------------"
curl -s "$BASE_URL/api/reports/cost-trend?months=3" | python3 -m json.tool
echo ""

echo "========================================"
echo "  API 测试完成"
echo "========================================"
