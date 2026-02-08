import { PrismaClient } from '@prisma/client';
/**
 * 抽獎服務
 * 負責處理抽獎相關的業務邏輯
 */
/**
 * 隨機抽選獎品（根據員工角色過濾）
 * 根據獎品的剩餘數量加權隨機選擇
 *
 * @param prisma - Prisma Client 實例
 * @param employeeRoleType - 員工角色類型（"A" = 可抽所有獎品, "B" = 只能抽萬元以下）
 * @returns 抽中的獎品 ID，如果沒有可用獎品則返回 null
 */
export async function drawRandomPrize(prisma, employeeRoleType) {
    // 建立查詢條件
    const whereCondition = {
        remaining: {
            gt: 0, // greater than 0，剩餘數量大於 0
        },
    };
    // 如果是 B 角色，只能抽萬元以下的獎品
    if (employeeRoleType === 'B') {
        whereCondition.value = {
            lt: 10000, // less than 10000
        };
    }
    // A 角色可以抽所有獎品，不需要額外條件
    // 取得可用的獎品
    const availablePrizes = await prisma.prize.findMany({
        where: whereCondition,
    });
    // 如果沒有可用獎品，返回 null
    if (availablePrizes.length === 0) {
        return null;
    }
    // 計算總剩餘數量（用於加權隨機）
    const totalRemaining = availablePrizes.reduce((sum, prize) => sum + prize.remaining, 0);
    // 生成 0 到 totalRemaining 之間的隨機數
    let random = Math.random() * totalRemaining;
    // 根據加權選擇獎品
    // 例如：獎品A剩3個，獎品B剩7個
    // 則獎品A被抽中的機率是 3/10，獎品B是 7/10
    for (const prize of availablePrizes) {
        random -= prize.remaining;
        if (random <= 0) {
            return prize.id;
        }
    }
    // 理論上不會執行到這裡，但為了安全起見返回第一個獎品
    return availablePrizes[0].id;
}
/**
 * 檢查員工是否已經抽過獎
 *
 * @param prisma - Prisma Client 實例
 * @param employeeId - 員工編號
 * @returns 如果已抽過獎返回 true，否則返回 false
 */
export async function hasEmployeeDrawn(prisma, employeeId) {
    const record = await prisma.drawRecord.findUnique({
        where: { employeeId },
    });
    return record !== null;
}
/**
 * 取得尚未抽獎的員工列表
 *
 * @param prisma - Prisma Client 實例
 * @returns 尚未抽獎的員工列表
 *
 * 角色說明：
 * - A 角色：可抽所有獎品
 * - B 角色：只能抽萬元以下獎品
 * - C 角色：不可抽獎（來賓、廠商、協力廠商等）
 *
 * 報到規則：
 * - 只有已報到的員工才能參與抽獎
 */
export async function getAvailableEmployees(prisma) {
    // 取得所有員工
    const allEmployees = await prisma.employee.findMany();
    // 取得已抽獎的員工 ID
    const drawnEmployeeIds = await prisma.drawRecord.findMany({
        select: { employeeId: true },
    });
    const drawnIds = new Set(drawnEmployeeIds.map((record) => record.employeeId));
    // 過濾出尚未抽獎且可以抽獎的員工
    // 條件：
    // 1. 未抽過獎
    // 2. 角色不是 C（C 角色不可抽獎）
    // 3. 已經報到（hasCheckedIn 為 true）
    return allEmployees.filter((employee) => !drawnIds.has(employee.employeeId) &&
        employee.roleType !== 'C' &&
        employee.hasCheckedIn === true);
}
/**
 * 取得抽獎統計資料
 *
 * @param prisma - Prisma Client 實例
 * @returns 統計資料
 */
export async function getDrawStatistics(prisma) {
    // 總員工數
    const totalEmployees = await prisma.employee.count();
    // 已抽獎人數
    const drawnCount = await prisma.drawRecord.count();
    // 總獎品數
    const totalPrizes = await prisma.prize.aggregate({
        _sum: {
            quantity: true,
        },
    });
    // 剩餘獎品數
    const remainingPrizes = await prisma.prize.aggregate({
        _sum: {
            remaining: true,
        },
    });
    // 各獎品的抽取情況
    const prizeDistribution = await prisma.prize.findMany({
        select: {
            id: true,
            name: true,
            value: true,
            quantity: true,
            remaining: true,
            _count: {
                select: {
                    drawRecords: true, // 計算該獎品被抽中的次數
                },
            },
        },
        orderBy: {
            value: 'desc',
        },
    });
    return {
        employees: {
            total: totalEmployees,
            drawn: drawnCount,
            remaining: totalEmployees - drawnCount,
        },
        prizes: {
            total: totalPrizes._sum.quantity || 0,
            remaining: remainingPrizes._sum.remaining || 0,
            drawn: (totalPrizes._sum.quantity || 0) - (remainingPrizes._sum.remaining || 0),
        },
        distribution: prizeDistribution.map((prize) => ({
            id: prize.id,
            name: prize.name,
            value: prize.value,
            quantity: prize.quantity,
            remaining: prize.remaining,
            drawn: prize._count.drawRecords,
        })),
    };
}
/**
 * 批次抽獎（自動為所有未抽獎的員工抽獎）
 *
 * @param prisma - Prisma Client 實例
 * @returns 抽獎結果列表
 */
export async function batchDraw(prisma) {
    // 取得所有尚未抽獎的員工
    const availableEmployees = await getAvailableEmployees(prisma);
    const results = [];
    // 為每位員工進行抽獎
    for (const employee of availableEmployees) {
        // 隨機抽選獎品
        const prizeId = await drawRandomPrize(prisma);
        if (!prizeId) {
            // 如果沒有獎品了，停止抽獎
            console.log('No more prizes available for batch draw');
            break;
        }
        // 取得獎品資訊
        const prize = await prisma.prize.findUnique({
            where: { id: prizeId },
        });
        if (!prize) {
            continue;
        }
        // 建立抽獎記錄並更新獎品剩餘數量
        const [record] = await prisma.$transaction([
            prisma.drawRecord.create({
                data: {
                    employeeId: employee.employeeId,
                    prizeId,
                    prizeName: prize.name,
                    prizeValue: prize.value,
                },
                include: {
                    employee: true,
                    prize: true,
                },
            }),
            prisma.prize.update({
                where: { id: prizeId },
                data: { remaining: { decrement: 1 } },
            }),
        ]);
        results.push(record);
    }
    return results;
}
//# sourceMappingURL=drawService.js.map