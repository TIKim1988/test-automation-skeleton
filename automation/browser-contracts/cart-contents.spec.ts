import { test, expect } from '@playwright/test';
import { CommercePage, type CartLine } from '../pages/commerce';
import { loadSelectors } from '../runner/selectors';
import { resolveLocator } from '../runner/interpreter';

const lines: CartLine[] = [
  { product: { guest_accessible_slug: 'fig', guest_accessible_name: '휘그' }, quantity: 2, unitPrice: 56000 },
  { product: { guest_accessible_slug: 'other', guest_accessible_name: '다른 상품' }, quantity: 1, unitPrice: 15000 },
];

test('상품명과 수량이 다른 영역에 있어도 각 행과 전체의 수량, 금액을 대조한다', async ({ page }) => {
  await page.setContent(`<main>
    <section>${lines.map(({ product, quantity, unitPrice }) => `
      <div>
        <div>
          <a href="/product/${product.guest_accessible_slug}">${product.guest_accessible_name}</a>
          <button aria-label="${product.guest_accessible_slug === 'fig' ? product.guest_accessible_name : '상품'} 제거"></button>
        </div>
        <div><p>내일 18시 이후 당일 도착</p></div>
        <div>
          <div><number-flow-react>${quantity}</number-flow-react><button aria-label="항목 삭제"></button><button aria-label="수량 증가"></button></div>
          <span>30%</span><number-flow-react>${(quantity * unitPrice).toLocaleString('en-US')}원</number-flow-react>
        </div>
      </div>`).join('')}</section>
    <div><span>총 상품 금액</span><number-flow-react>127,000원</number-flow-react></div>
    <button><number-flow-react>3</number-flow-react>개 상품 주문하기</button>
  </main>`);
  const cart = new CommercePage(page, lines[0].product);
  await cart.assertCartContents(lines);
  await expect(cart.cartRow().getByRole('button', { name: '수량 증가' })).toHaveCount(1);
  await expect(cart.cartRemoveButton()).toHaveAttribute('aria-label', '휘그 제거');
  const selectors = loadSelectors('selectors');
  await expect(resolveLocator(page, selectors, 'cart_item', {})).toHaveCount(2);
  await expect(resolveLocator(page, selectors, 'remove_item_x_button', {})).toHaveCount(2);
});

test('빈 장바구니는 상태 안내와 본문의 두 이동 링크가 보여야 한다', async ({ page }) => {
  await page.setContent(`<header><a href="/">홈으로</a></header>
    <main><div role="status"><p>장바구니가 비어 있어요</p>
      <a href="/store">쇼핑하기</a><a href="/">홈으로</a>
    </div></main>`);
  await new CommercePage(page, lines[0].product).assertEmptyCart();
});
