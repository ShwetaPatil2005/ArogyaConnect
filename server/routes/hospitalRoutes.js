const express = require('express');
const router = express.Router();
const hospitalController = require('../controllers/hospitalController');

router.get('/search', hospitalController.searchHospitals);
router.get('/compare', hospitalController.compareHospitals);
router.get('/meta', hospitalController.getHospitalMeta);
router.get('/geocode', hospitalController.geocodeArea);
router.get('/nearby', hospitalController.getNearbyHospitals);
router.get('/:id', hospitalController.getHospitalById);   // keep last

module.exports = router;
