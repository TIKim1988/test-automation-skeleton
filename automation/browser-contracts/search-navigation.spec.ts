import { test, expect } from '@playwright/test';
import { customSteps } from '../steps/custom';

test('헤더 검색은 Enter로 제출하고 검색어가 바뀔 때마다 새 결과 제목까지 기다린다', async ({ page }) => {
  await page.route('https://search.test/', route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<header>
      <button onclick="document.querySelector('form').hidden=false">검색</button>
      <form role="search" hidden>
        <input type="search" role="combobox" aria-label="검색어" name="q">
        <button type="button">검색 닫기</button>
      </form>
    </header>
    <main><h1>홈</h1><h2>검색 결과</h2></main>
    <script>
      document.querySelector('form').onsubmit = event => {
        event.preventDefault();
        const query = document.querySelector('input').value;
        history.pushState(null, '', '/search?q=' + encodeURIComponent(query));
        event.target.hidden = true;
        setTimeout(() => document.querySelector('h1').textContent = "'" + query + "' 검색 결과", 100);
      };
    </script>`,
  }));
  await page.goto('https://search.test/');
  for (const value of ['페로몬', '네이키드 휘그']) {
    await customSteps.search_for(page, { action: 'custom', value }, {});
    expect(new URL(page.url()).searchParams.get('q')).toBe(value);
    expect(await page.locator('h1').innerText()).toBe(`'${value}' 검색 결과`);
  }
});
