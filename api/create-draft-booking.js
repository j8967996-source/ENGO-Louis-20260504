const { createDraftBooking } = require("../lib/booking-service");

/**
 * API endpoint for creating draft bookings (can also be called externally)
 * POST /api/create-draft-booking
 */
async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const result = await createDraftBooking(req.body);

  if (result.success) {
    return res.status(200).json(result);
  }
  return res.status(400).json(result);
}

module.exports = handler;
