import { expect, test, type Page } from '@playwright/test';
import { CommercePage } from '../pages/commerce';

const product = { guest_accessible_slug: 'fig', guest_accessible_name: '휘그' };
const baseURL = 'https://cart.test';
test.use({baseURL});

const message = {
  none: '',
  toast: '<div role="region" aria-label="장바구니에 담았어요"><p role="status">장바구니에 담았어요</p></div>',
  dialog: '<div role="dialog" aria-label="장바구니에 담았어요"><h2>장바구니에 담았어요</h2><button>장바구니 보기</button></div>',
};

async function fixture(page: Page, notice: keyof typeof message, initial = 0, persist = true) {
  let quantity = initial;
  const cartReads: number[] = [];
  await page.route(`${baseURL}/product/fig`, route => route.fulfill({contentType: 'text/html; charset=utf-8', body: `
    <main><h1>휘그</h1><div><span>총 상품 금액</span><number-flow-react>1</number-flow-react>
      <number-flow-react>1,000원</number-flow-react></div>
      <button onclick="document.querySelector('main').insertAdjacentHTML('beforeend', ${JSON.stringify(message[notice]).replaceAll('"', '&quot;')}); fetch('/api/cart', {method:'POST'})">장바구니 담기</button>
    </main>`}));
  await page.route(`${baseURL}/api/cart`, async route => {
    // 알림과 헤더는 담기 저장보다 먼저 도착할 수 있다.
    await new Promise(resolve => setTimeout(resolve, 150));
    if (persist) quantity++;
    await route.fulfill({json:{items: quantity ? [{quantity}] : []}});
  });
  await page.route(`${baseURL}/cart`, route => {
    cartReads.push(quantity);
    const total = (quantity * 1000).toLocaleString('en-US');
    const row = quantity ? `<div><div><a href="/product/fig">휘그</a><button aria-label="휘그 제거"></button></div>
      <div><number-flow-react>${quantity}</number-flow-react><button>수량 증가</button></div>
      <number-flow-react>${total}원</number-flow-react></div>` : '';
    return route.fulfill({contentType: 'text/html; charset=utf-8', body: `<main>${row}<div><span>총 상품 금액</span>
      <number-flow-react>${total}원</number-flow-react></div><button>${quantity}개 상품 주문하기</button></main>`});
  });
  return cartReads;
}

for (const notice of ['none', 'toast', 'dialog'] as const) {
  test(`담기 알림이 ${notice}여도 저장된 장바구니가 일치하면 통과한다`, async ({page}) => {
    const cartReads = await fixture(page, notice);
    await expect(new CommercePage(page, product).addProduct()).resolves.toBe(1000);
    expect(cartReads).toEqual([1]);
  });
}

test('성공 토스트와 HTTP 200이 있어도 장바구니가 비어 있으면 실패한다', async ({page}) => {
  const cartReads = await fixture(page, 'toast', 0, false);
  await expect(new CommercePage(page, product).addProduct()).rejects.toThrow(/toHaveCount/);
  expect(cartReads).toEqual([0]);
});

test('같은 상품을 한 번 더 담을 때 실제 수량이 증가해야 통과한다', async ({page}) => {
  const cartReads = await fixture(page, 'none', 1);
  await expect(new CommercePage(page, product).addProduct(1, [{product, quantity:1, unitPrice:1000}])).resolves.toBe(1000);
  expect(cartReads).toEqual([2]);
});

test('성공 팝업과 HTTP 200이 있어도 같은 상품 수량이 그대로면 실패한다', async ({page}) => {
  await fixture(page, 'dialog', 1, false);
  await expect(new CommercePage(page, product).addProduct(1, [{product, quantity:1, unitPrice:1000}]))
    .rejects.toThrow('장바구니 상품 수량이 예상과 일치해야 해.');
});
