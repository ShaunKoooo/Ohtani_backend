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
export declare function drawRandomPrize(prisma: PrismaClient, employeeRoleType?: string): Promise<number | null>;
/**
 * 檢查員工是否已經抽過獎
 *
 * @param prisma - Prisma Client 實例
 * @param employeeId - 員工編號
 * @returns 如果已抽過獎返回 true，否則返回 false
 */
export declare function hasEmployeeDrawn(prisma: PrismaClient, employeeId: string): Promise<boolean>;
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
export declare function getAvailableEmployees(prisma: PrismaClient): Promise<{
    id: number;
    name: string;
    createdAt: Date;
    employeeId: string;
    roleType: string;
    department: string | null;
    hireDate: string | null;
    hasCheckedIn: boolean;
    checkedInAt: Date | null;
}[]>;
/**
 * 取得抽獎統計資料
 *
 * @param prisma - Prisma Client 實例
 * @returns 統計資料
 */
export declare function getDrawStatistics(prisma: PrismaClient): Promise<{
    employees: {
        total: number;
        drawn: number;
        remaining: number;
    };
    prizes: {
        total: number;
        remaining: number;
        drawn: number;
    };
    distribution: {
        id: number;
        name: string;
        value: number;
        quantity: number;
        remaining: number;
        drawn: number;
    }[];
}>;
/**
 * 批次抽獎（自動為所有未抽獎的員工抽獎）
 *
 * @param prisma - Prisma Client 實例
 * @returns 抽獎結果列表
 */
export declare function batchDraw(prisma: PrismaClient): Promise<({
    prize: {
        id: number;
        name: string;
        value: number;
        quantity: number;
        remaining: number;
        imageUrl: string | null;
        requireRoleA: boolean;
        createdAt: Date;
    };
    employee: {
        id: number;
        name: string;
        createdAt: Date;
        employeeId: string;
        roleType: string;
        department: string | null;
        hireDate: string | null;
        hasCheckedIn: boolean;
        checkedInAt: Date | null;
    };
} & {
    id: number;
    employeeId: string;
    prizeId: number;
    prizeName: string;
    prizeValue: number;
    drawnAt: Date;
})[]>;
//# sourceMappingURL=drawService.d.ts.map