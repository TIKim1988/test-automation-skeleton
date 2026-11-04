import { test, expect } from '@playwright/test';
import { customSteps } from '../steps/custom';

test('자동 검색의 예약된 이동이 끝난 뒤 다음 상품 동작을 실행한다', async ({ page }) => {
  await page.route('https://search.test/', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `
    <header><input type="search" aria-label="상품 검색" oninput="
      document.documentElement.dataset.searchPending='true';
      setTimeout(() => { history.replaceState(null, '', '/search?q='+encodeURIComponent(this.value)); document.documentElement.dataset.searchPending='false'; }, 150);
    "><button aria-label="검색" onclick="history.pushState(null, '', '/search?q='+encodeURIComponent(document.querySelector('input').value))">검색</button></header>
    <main><h1>상품검색</h1></main>` }));
  await page.goto('https://search.test/');
  await customSteps.search_for(page, { action: 'custom', value: '페로몬' }, {});
  expect(await page.locator('html').getAttribute('data-search-pending')).toBe('false');
});
