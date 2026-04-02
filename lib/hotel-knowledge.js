/**
 * 飯店知識庫 - 在這裡定義飯店的基本資訊和常見問答
 * 之後接入 AI 時，這些資訊會作為 system prompt 的一部分
 */

const hotelInfo = {
  name: "H Hospitality Group",
  // TODO: 請根據實際資訊修改以下內容
  checkIn: "15:00",
  checkOut: "11:00",
  address: "請填入飯店地址",
  phone: "請填入聯絡電話",
  email: "請填入聯絡信箱",
  website: "請填入官方網站",
};

const faq = [
  {
    keywords: ["入住", "check in", "checkin"],
    answer: `入住時間為下午 ${hotelInfo.checkIn}，如需提早入住請提前聯繫我們。`,
  },
  {
    keywords: ["退房", "check out", "checkout"],
    answer: `退房時間為上午 ${hotelInfo.checkOut}，如需延遲退房請提前告知。`,
  },
  {
    keywords: ["地址", "位置", "怎麼去", "交通"],
    answer: `我們的地址是：${hotelInfo.address}。如需交通指引，歡迎來電 ${hotelInfo.phone} 洽詢。`,
  },
  {
    keywords: ["停車", "車位", "parking"],
    answer: "本飯店提供住客免費停車服務，請於入住時向櫃台索取停車證。",
  },
  {
    keywords: ["早餐", "breakfast"],
    answer: "早餐供應時間為 07:00 至 10:00，住客可享用自助式早餐。",
  },
  {
    keywords: ["wifi", "網路", "上網"],
    answer: "全館提供免費 Wi-Fi，密碼請於入住時向櫃台索取。",
  },
  {
    keywords: ["訂房", "預訂", "booking", "reserve"],
    answer: `如需訂房，請透過官方網站或來電 ${hotelInfo.phone} 預訂。`,
  },
  {
    keywords: ["取消", "cancel"],
    answer: "取消訂房政策：入住日 3 天前可免費取消，3 天內取消將收取首晚房費。詳情請洽訂房組。",
  },
  {
    keywords: ["寵物", "pet", "狗", "貓"],
    answer: "目前本飯店不接受寵物入住，敬請見諒。如有需要，我們可協助推薦附近寵物寄宿。",
  },
];

/**
 * 用關鍵字比對 FAQ，回傳最相關的答案
 * 這是 AI 接入前的簡易回覆邏輯
 */
function findAnswer(userMessage) {
  const msg = userMessage.toLowerCase();
  for (const item of faq) {
    if (item.keywords.some((kw) => msg.includes(kw))) {
      return item.answer;
    }
  }
  return null;
}

/**
 * 產生 AI 用的 system prompt
 */
function getSystemPrompt() {
  const faqText = faq
    .map((item) => `Q: ${item.keywords[0]} → A: ${item.answer}`)
    .join("\n");

  return `你是「${hotelInfo.name}」的 AI 客服助理。請用親切、專業的繁體中文回覆客人的問題。

飯店基本資訊：
- 飯店名稱：${hotelInfo.name}
- 入住時間：${hotelInfo.checkIn}
- 退房時間：${hotelInfo.checkOut}
- 地址：${hotelInfo.address}
- 電話：${hotelInfo.phone}
- 信箱：${hotelInfo.email}

常見問答：
${faqText}

注意事項：
- 如果不確定答案，請引導客人聯繫真人客服（電話 ${hotelInfo.phone}）
- 回覆要簡潔有禮，避免過長
- 不要編造飯店沒有的服務或設施`;
}

module.exports = { hotelInfo, faq, findAnswer, getSystemPrompt };
