import { test, expect } from '@playwright/test';
import { assertProductQuantity, productTotal } from '../pages/commerce';

for (const discounted of [false, true]) {
  test(`할인 ${discounted ? '있음' : '없음'} 상태에서 수량과 할인율을 제외한 상품 합계를 읽는다`, async ({ page }) => {
    await page.setContent(`<main><div><span>총 <number-flow-react>1</number-flow-react>개</span>
      ${discounted ? '<number-flow-react>30%</number-flow-react>' : ''}
      <number-flow-react id="amount"></number-flow-react></div></main>`);
    await page.locator('#amount').evaluate(element => {
      element.attachShadow({ mode: 'open' }).innerHTML = '<span inert>80,000원</span><span>56,000원</span>';
    });
    await assertProductQuantity(page, 1);
    expect(await productTotal(page)).toBe(56000);
    await page.locator('#amount').evaluate(element => {
      element.shadowRoot!.innerHTML = '<span inert>56,000원</span><span>112,000원</span>';
    });
    expect(await productTotal(page)).toBe(112000);
  });
}

test('원화 합계가 없거나 둘 이상이면 잘못된 가격으로 통과하지 않는다', async ({ page }) => {
  await page.setContent('<main><div><span>총 <number-flow-react>1</number-flow-react>개</span><number-flow-react>30%</number-flow-react></div></main>');
  await expect(productTotal(page)).rejects.toThrow('현재 원화 금액이 하나');
  await page.locator('main > div').evaluate(element => {
    element.insertAdjacentHTML('beforeend', '<number-flow-react>56,000원</number-flow-react><number-flow-react>80,000원</number-flow-react>');
  });
  await expect(productTotal(page)).rejects.toThrow('현재 원화 금액이 하나');
});
