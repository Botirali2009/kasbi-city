import type { BuffetFoodId } from './needs';

export type ShopItemId = 'backpack' | 'sneakers' | 'phone' | 'bicycle' | 'room_upgrade';

export interface ShopItemDef {
  id: ShopItemId;
  title: string;
  desc: string;
  price: number;
  icon: 'backpack' | 'footprints' | 'smartphone' | 'bike' | 'home';
}

export interface WalletTransaction {
  id: string;
  amount: number; // + income, - expense
  reason: string;
  day: number;
  time: string;
}

export interface EconomySaveData {
  balance: number;
  totalEarned: number;
  totalSpent: number;
  ownedItems: ShopItemId[];
  transactions: WalletTransaction[];
  earnedToday: number;
  spentToday: number;
  jobsDoneToday: number;
  lastDayTracked: number;
}

export const BUFFET_PRICES: Record<BuffetFoodId, number> = {
  somsa: 5000,
  non: 3000,
  choy: 2000,
};

export const ECONOMY_CONFIG = {
  STARTING_BALANCE: 25000,
  DAILY_ALLOWANCE: 10000,
  GPA_STIPEND_40: 8000,
  GPA_STIPEND_45: 15000,
  MAX_TRANSACTIONS: 25,
} as const;

export const SHOP_ITEMS: ShopItemDef[] = [
  {
    id: 'backpack',
    title: 'Qulay ryukzak',
    desc: 'Charchoq 25% sekinroq tushadi',
    price: 60000,
    icon: 'backpack',
  },
  {
    id: 'sneakers',
    title: 'Yengil krossovka',
    desc: 'Yurish va yugurish +15% tezroq',
    price: 120000,
    icon: 'footprints',
  },
  {
    id: 'phone',
    title: 'Yangi smartfon',
    desc: 'Vazifa va ish masofasini ko‘rsatadi',
    price: 200000,
    icon: 'smartphone',
  },
  {
    id: 'bicycle',
    title: 'Velosiped',
    desc: '10-bosqich transport uchun tayyor',
    price: 450000,
    icon: 'bike',
  },
  {
    id: 'room_upgrade',
    title: 'Xona jamg‘armasi',
    desc: 'Katta orzu va uzoq muddatli maqsad',
    price: 1500000,
    icon: 'home',
  },
];

export function formatSom(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.round(Math.abs(amount));
  return `${sign}${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`;
}

export class EconomyManager {
  private balance: number = ECONOMY_CONFIG.STARTING_BALANCE;
  private totalEarned = 0;
  private totalSpent = 0;
  private owned = new Set<ShopItemId>();
  private transactions: WalletTransaction[] = [];
  private earnedToday = 0;
  private spentToday = 0;
  private jobsDoneToday = 0;
  private lastDayTracked = 1;
  private seq = 0;

  public ensureDay(day: number): void {
    if (this.lastDayTracked !== day) {
      this.lastDayTracked = day;
      this.earnedToday = 0;
      this.spentToday = 0;
      this.jobsDoneToday = 0;
    }
  }

  public getBalance(): number {
    return this.balance;
  }

  public hasItem(id: ShopItemId): boolean {
    return this.owned.has(id);
  }

  public getOwnedItems(): ShopItemId[] {
    return Array.from(this.owned);
  }

  public getTransactions(): WalletTransaction[] {
    return this.transactions;
  }

  public getEarnedToday(): number {
    return this.earnedToday;
  }

  public getSpentToday(): number {
    return this.spentToday;
  }

  public getJobsDoneToday(): number {
    return this.jobsDoneToday;
  }

  public recordJobCompleted(): void {
    this.jobsDoneToday++;
  }

  public earn(amount: number, reason: string, day: number, time: string): void {
    const clean = Math.max(0, Math.round(amount));
    if (clean <= 0) return;
    this.ensureDay(day);
    this.balance += clean;
    this.totalEarned += clean;
    this.earnedToday += clean;
    this.pushTx(clean, reason, day, time);
  }

  public spend(amount: number, reason: string, day: number, time: string): boolean {
    const clean = Math.max(0, Math.round(amount));
    if (clean <= 0) return true;
    if (this.balance < clean) return false;
    this.ensureDay(day);
    this.balance -= clean;
    this.totalSpent += clean;
    this.spentToday += clean;
    this.pushTx(-clean, reason, day, time);
    return true;
  }

  public buyItem(id: ShopItemId, day: number, time: string): { ok: boolean; reason?: string; item?: ShopItemDef } {
    const item = SHOP_ITEMS.find((s) => s.id === id);
    if (!item) return { ok: false, reason: 'Buyum topilmadi' };
    if (this.owned.has(id)) return { ok: false, reason: 'Allaqachon sotib olingan' };
    if (this.balance < item.price) return { ok: false, reason: 'Mablag‘ yetarli emas' };
    this.spend(item.price, item.title, day, time);
    this.owned.add(id);
    return { ok: true, item };
  }

  public resetDayCountersOnly(nextDay: number): void {
    this.lastDayTracked = nextDay;
    this.earnedToday = 0;
    this.spentToday = 0;
    this.jobsDoneToday = 0;
  }

  public resetFull(): void {
    this.balance = ECONOMY_CONFIG.STARTING_BALANCE;
    this.totalEarned = 0;
    this.totalSpent = 0;
    this.owned.clear();
    this.transactions = [];
    this.earnedToday = 0;
    this.spentToday = 0;
    this.jobsDoneToday = 0;
    this.lastDayTracked = 1;
  }

  public serialize(): EconomySaveData {
    return {
      balance: this.balance,
      totalEarned: this.totalEarned,
      totalSpent: this.totalSpent,
      ownedItems: Array.from(this.owned),
      transactions: this.transactions.slice(0, ECONOMY_CONFIG.MAX_TRANSACTIONS),
      earnedToday: this.earnedToday,
      spentToday: this.spentToday,
      jobsDoneToday: this.jobsDoneToday,
      lastDayTracked: this.lastDayTracked,
    };
  }

  public restore(data?: Partial<EconomySaveData> | null): void {
    if (!data) return;
    if (typeof data.balance === 'number' && Number.isFinite(data.balance)) {
      this.balance = Math.max(0, Math.round(data.balance));
    }
    if (typeof data.totalEarned === 'number' && Number.isFinite(data.totalEarned)) {
      this.totalEarned = Math.max(0, Math.round(data.totalEarned));
    }
    if (typeof data.totalSpent === 'number' && Number.isFinite(data.totalSpent)) {
      this.totalSpent = Math.max(0, Math.round(data.totalSpent));
    }
    if (Array.isArray(data.ownedItems)) {
      const valid = new Set<ShopItemId>(SHOP_ITEMS.map((i) => i.id));
      this.owned = new Set(data.ownedItems.filter((x): x is ShopItemId => valid.has(x)));
    }
    if (Array.isArray(data.transactions)) {
      this.transactions = data.transactions
        .filter(
          (t) =>
            t &&
            typeof t.amount === 'number' &&
            typeof t.reason === 'string' &&
            typeof t.day === 'number' &&
            typeof t.time === 'string',
        )
        .slice(0, ECONOMY_CONFIG.MAX_TRANSACTIONS);
    }
    if (typeof data.earnedToday === 'number' && Number.isFinite(data.earnedToday)) {
      this.earnedToday = Math.max(0, Math.round(data.earnedToday));
    }
    if (typeof data.spentToday === 'number' && Number.isFinite(data.spentToday)) {
      this.spentToday = Math.max(0, Math.round(data.spentToday));
    }
    if (typeof data.jobsDoneToday === 'number' && Number.isFinite(data.jobsDoneToday)) {
      this.jobsDoneToday = Math.max(0, Math.round(data.jobsDoneToday));
    }
    if (typeof data.lastDayTracked === 'number' && Number.isFinite(data.lastDayTracked)) {
      this.lastDayTracked = Math.max(1, Math.floor(data.lastDayTracked));
    }
  }

  private pushTx(amount: number, reason: string, day: number, time: string): void {
    this.seq++;
    this.transactions.unshift({
      id: `${day}-${time}-${this.seq}`,
      amount,
      reason,
      day,
      time,
    });
    if (this.transactions.length > ECONOMY_CONFIG.MAX_TRANSACTIONS) {
      this.transactions.length = ECONOMY_CONFIG.MAX_TRANSACTIONS;
    }
  }
}
