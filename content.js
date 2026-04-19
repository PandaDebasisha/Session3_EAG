// content.js
function extractProductInfo() {
  const title = document.title;
  // Common selectors for price
  const priceSelectors = [
    '.a-price .a-offscreen', // Amazon
    '[data-testid="price-and-discounted-price"]',
    '.price',
    '.product-price',
    '.a-price-whole'
  ];
  
  let price = "Not perfectly identified, check description.";
  for (const selector of priceSelectors) {
    const el = document.querySelector(selector);
    if (el && el.innerText.trim()) {
      price = el.innerText.trim();
      break;
    }
  }

  // Get some text from the body to give context, limiting to first 3000 chars of visible text roughly
  // To keep it simple, get meta description and some headings.
  const metaDesc = document.querySelector('meta[name="description"]')?.content || '';
  
  // Try to find a specs table or bullets (Amazon specific or generic)
  const bulletsEl = document.querySelector('#feature-bullets') || document.querySelector('.product-specs') || document.querySelector('#productDescription');
  const bullets = bulletsEl ? bulletsEl.innerText : '';

  return {
    url: window.location.href,
    title,
    price,
    description: metaDesc,
    details: bullets.substring(0, 1500)
  };
}

// Listen for messages from background
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "extract_info") {
    sendResponse(extractProductInfo());
  }
  return true;
});
