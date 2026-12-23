import { expect, type Page, type Locator } from '@playwright/test';
import { displayedText } from './rendered-text';

export function productTotals(page: Page) { return page.getByRole('main').getByText(/^총\s/).locator('..'); }
async function singleAmount(scope: Locator) {
  const values = await Promise.all((await scope.locator('number-flow-react').all()).map(displayedText));
  const amounts = values.filter(value => /^-?[\d,]+원$/.test(value));
  expect(amounts, '상품 합계 영역에는 현재 원화 금액이 하나 있어야 해.').toHaveLength(1);
  return won(amounts[0]);
}
export function productTotal(page: Page) {
  return singleAmount(productTotals(page));
}
export async function assertProductQuantity(page: Page, quantity: number) {
  await expect.poll(() => displayedText(productTotals(page).locator('number-flow-react').nth(0))).toBe(String(quantity));
}

export function won(text: string): number {
  const match = text.trim().match(/^(-?[\d,]+)원$/);
  if (!match) throw new Error(`원화 금액을 읽을 수 없어: ${text}`);
  return Number(match[1].replaceAll(',', ''));
}
export function moneyByLabel(page: Page, label: string): Locator {
  return page.getByRole('main').getByText(label, { exact: true }).locator('..').locator('number-flow-react');
}
export type GuestProduct = { guest_accessible_slug: string; guest_accessible_name: string };
export type CartLine = { product: GuestProduct; quantity: number; unitPrice: number };

export function positiveQuantity(value: string | undefined, fallback = 1): number {
  const quantity = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error(`수량은 1 이상의 정수여야 해: ${value}`);
  return quantity;
}

export class CommercePage {
  constructor(readonly page: Page, readonly product: GuestProduct) {}
  private cartRows() {
    // 상품명과 제거 버튼이 있는 머리글의 형제 영역에 수량과 할인가 합계가 있다.
    return this.page.getByRole('main').locator('div:has(> div > button[aria-label$=" 제거"])');
  }
  cartRow() {
    return this.cartRows()
      .filter({ has: this.page.getByRole('link', { name: this.product.guest_accessible_name, exact: true }) });
  }
  cartRemoveButton() {
    return this.cartRow().getByRole('button', { name: / 제거$/ });
  }
  async addProduct(quantity = 1, existing: CartLine[] = []) {
    positiveQuantity(String(quantity));
    await this.page.goto(`/product/${this.product.guest_accessible_slug}`, {waitUntil:'domcontentloaded'});
    await expect(this.page.getByRole('main').getByRole('heading', { name: this.product.guest_accessible_name, exact: true })).toBeVisible();
    await assertProductQuantity(this.page, 1);
    await expect.poll(() => productTotal(this.page)).toBeGreaterThan(0);
    const unitPrice = await productTotal(this.page);
    for (let current = 1; current < quantity; current++) {
      await this.page.getByRole('main').getByRole('button', {name:'수량 증가',exact:true}).click();
      await assertProductQuantity(this.page, current + 1);
    }
    await expect.poll(() => productTotal(this.page)).toBe(unitPrice * quantity);
    await this.page.getByRole('button', { name: '장바구니 담기', exact: true }).click();
    const dialog = this.page.getByRole('dialog', { name: '장바구니에 담았어요', exact: true });
    // dialog wrapper는 크기가 0일 수 있어. 사용자가 보는 제목과 버튼을 기다려.
    await expect(dialog.getByRole('heading', {name:'장바구니에 담았어요',exact:true})).toBeVisible();
    await dialog.getByRole('button', { name: '장바구니 보기', exact: true }).click();
    await expect(this.page).toHaveURL(/\/cart(?:\?|$)/);
    const previous = existing.find(line => line.product.guest_accessible_slug === this.product.guest_accessible_slug);
    const lines = existing.filter(line => line !== previous);
    if (previous) expect(unitPrice, '재담기 중 상품 판매가가 바뀌면 기준 금액을 다시 확인해야 해.').toBe(previous.unitPrice);
    await this.assertCartContents([...lines, {product:this.product, quantity:quantity + (previous?.quantity ?? 0), unitPrice}]);
    return unitPrice;
  }
  async assertCart(quantity: number, unitPrice: number) {
    positiveQuantity(String(quantity));
    await this.assertCartContents([{product:this.product, quantity, unitPrice}]);
  }
  async assertCartContents(lines: CartLine[]) {
    if (!lines.length) throw new Error('빈 장바구니는 assertEmptyCart로 검증해.');
    await expect(this.cartRows()).toHaveCount(lines.length);
    for (const line of lines) {
      const row = new CommercePage(this.page, line.product).cartRow();
      await expect(row).toHaveCount(1);
      await expect(row.getByRole('link', {name:line.product.guest_accessible_name,exact:true}))
        .toHaveAttribute('href', `/product/${line.product.guest_accessible_slug}`);
      const control = row.getByRole('button', {name:'수량 증가',exact:true}).locator('..');
      const quantity = control.locator('number-flow-react');
      await expect(quantity).toBeVisible();
      await expect.poll(() => displayedText(quantity)).toBe(String(line.quantity));
      // 행의 p는 배송 안내다. 상품 상세의 단가와 장바구니의 행 합계를 비교한다.
      await expect.poll(() => singleAmount(row)).toBe(line.unitPrice * line.quantity);
    }
    const quantity = lines.reduce((total, line) => total + line.quantity, 0);
    const total = lines.reduce((total, line) => total + line.unitPrice * line.quantity, 0);
    await expect.poll(() => displayedText(this.page.getByRole('button', {name:/상품 주문하기$/}))).toBe(`${quantity}개상품주문하기`);
    await expect.poll(async () => won(await displayedText(moneyByLabel(this.page, '총 상품 금액')))).toBe(total);
  }
  async assertEmptyCart() {
    const main = this.page.getByRole('main');
    await expect(main.getByRole('status').getByText('장바구니가 비어 있어요', {exact:true})).toBeVisible();
    await expect(this.cartRows()).toHaveCount(0);
    await expect(main.getByRole('button', {name:/상품 주문하기$/})).toHaveCount(0);
    await expect(main.getByRole('link', {name:'쇼핑하기',exact:true})).toBeVisible();
    await expect(main.getByRole('link', {name:'홈으로',exact:true})).toBeVisible();
  }
  async assertCheckout(unitPrice: number, quantity = 1) {
    positiveQuantity(String(quantity));
    await expect(this.page).toHaveURL(/\/checkout(?:\?|$)/);
    const summary = this.page.getByRole('main').getByRole('complementary');
    await expect(summary.getByRole('link', { name: this.product.guest_accessible_name, exact: true }))
      .toHaveAttribute('href', `/product/${this.product.guest_accessible_slug}`);
    await expect(summary.getByText(`${quantity}개`, { exact: true })).toBeVisible();
    await expect.poll(async () => won(await displayedText(moneyByLabel(this.page, '상품 합계')))).toBe(unitPrice * quantity);
    // 주소, 배송, 할인 적용 전 상품 합계만 비교해. 최종 결제는 실행하지 않아.
    await expect(summary.getByRole('button', { name: /결제하기$/ })).toBeVisible();
  }
}
