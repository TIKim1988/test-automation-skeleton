import { test, expect } from '@playwright/test';
import { loadSelectors } from '../runner/selectors';
import { resolveLocator } from '../runner/interpreter';

test('상품명이 붙어도 지정한 상품의 찜하기 버튼만 클릭한다', async ({page}) => {
  await page.setContent(`<main>
    <article><a href="/product/other">다른 상품</a><button aria-label="다른 상품 찜하기"></button></article>
    <article><a href="/product/fig">휘그</a>
      <button aria-label="휘그 찜하기" onclick="this.dataset.clicked='yes'"></button>
      <button aria-label="휘그 찜하기 취소"></button></article>
  </main>`);
  const wishlist = resolveLocator(page, loadSelectors('selectors'), 'store_wishlist_button',
    { product: { guest_accessible_slug: 'fig' } });
  await expect(wishlist).toHaveCount(1);
  await wishlist.click();
  await expect(page.getByRole('button', { name: '휘그 찜하기', exact: true })).toHaveAttribute('data-clicked', 'yes');
});
