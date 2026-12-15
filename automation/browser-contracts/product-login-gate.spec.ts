import { expect, test, type Page } from '@playwright/test';
import { customSteps } from '../steps/custom';

const assertGate = (page: Page) => customSteps.assert_product_login_gate(page, { action: 'custom' }, {});

async function openProduct(page: Page, content: string) {
  const url = 'https://gate.test/product/restricted';
  await page.route(url, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<header><a href="/signin">로그인</a></header><main>${content}</main>`,
  }));
  await page.goto(url);
}

function inlineGate(callback: string) {
  return `<section aria-label="성인 상품 로그인 안내">
      <a href="/signin?callbackUrl=${encodeURIComponent(callback)}">로그인하고 상품보기</a>
    </section>
    <section><p>상세 정보는 로그인 후 볼 수 있어요.</p>
      <a href="/signin?callbackUrl=%2Fproduct%2Frestricted">로그인하고 상품보기</a>
    </section>`;
}

test('별도 로그인 안내는 본문 제목과 로그인 링크가 있어야 한다', async ({ page }) => {
  await openProduct(page, '<h1>로그인이 필요한 상품이에요.</h1><a href="/signin">로그인</a>');
  await assertGate(page);
});

test('본문 로그인 링크가 없으면 헤더의 로그인만으로 통과하지 않는다', async ({ page }) => {
  await openProduct(page, '<h1>로그인이 필요한 상품이에요.</h1>');
  await expect(assertGate(page)).rejects.toThrow('로그인 안내 본문에 로그인 링크가 필요합니다.');
});

test('상품 안의 로그인 안내는 상세 정보 제한과 원래 상품 복귀 링크를 검증한다', async ({ page }) => {
  await openProduct(page, inlineGate('/product/restricted'));
  await assertGate(page);
});

test('상품 정보 링크가 정상이어도 구매 영역의 복귀 상품이 다르면 실패한다', async ({ page }) => {
  await openProduct(page, inlineGate('/product/other'));
  await expect(assertGate(page)).rejects.toThrow('로그인 후 원래 상품으로 돌아가야 합니다.');
});
