// v290: set where a shot finished – the quick button when it's one (Fairway · Rough · Green · Bunker; on the green In the hole · Green · Rough · Bunker),
// otherwise the More ▾ list. Tests call fin(page, k, value) instead of picking from the old Finished dropdown.
module.exports = async function fin(page, k, v) {
  await page.waitForSelector('select[data-f="fin"][data-k="' + k + '"]', { state: 'attached' }); // the card's More ▾ list is always there
  const q = '#finq [data-act="finq"][data-k="' + k + '"][data-v="' + v + '"]';
  if (await page.$(q)) return page.click(q);
  return page.selectOption('select[data-f="fin"][data-k="' + k + '"]', v);
};
