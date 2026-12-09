const express = require("express");
const rateLimit = require("express-rate-limit");
const {
  parseSearch,
} = require("../services/chargingStations");
const { createChargingFinder } = require("../services/chargingCoverage");
function createChargingRouter(service = createChargingFinder()) {
  const router = express.Router();
  router.use(
    rateLimit({
      windowMs: 60000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  router.get("/config", (req, res) =>
    res.json({ success: true, ...service.config() }),
  );
  router.get("/stations", async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      res.json(await service.stations(parseSearch(req.query)));
    } catch (error) {
      res
        .status(error.status || 503)
        .json({ success: false, message: error.message });
    }
  });
  router.get("/locations", async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      res.json({
        success: true,
        locations: await service.geocode(req.query.q),
      });
    } catch (error) {
      res
        .status(error.status || 503)
        .json({
          success: false,
          message: error.status
            ? error.message
            : "Location search is temporarily unavailable. Select a listed city or retry.",
        });
    }
  });
  return router;
}
module.exports = { createChargingRouter };
