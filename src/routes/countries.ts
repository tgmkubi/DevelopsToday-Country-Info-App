import { Router } from 'express';
import { CountriesController } from '../controllers/countriesController';
import { handleValidationErrors, asyncHandler } from '../validation';

const router = Router();
const countriesController = new CountriesController();

/**
 * @swagger
 * /countries:
 *   get:
 *     summary: Get list of available countries
 *     description: |
 *       Retrieves a comprehensive list of all countries available for querying.
 *       This endpoint aggregates data from external APIs to provide country codes and names.
 *
 *       **Data Source**: Date Nager API
 *
 *       **Use Cases**:
 *       - Populate country selection dropdowns
 *       - Validate country codes before making detailed queries
 *       - Display available countries for holiday calendar integration
 *     tags: [Countries]
 *     responses:
 *       200:
 *         description: Successfully retrieved list of available countries
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Country'
 *             examples:
 *               success:
 *                 summary: Successful response
 *                 value:
 *                   success: true
 *                   data:
 *                     - countryCode: "US"
 *                       name: "United States"
 *                     - countryCode: "CA"
 *                       name: "Canada"
 *                     - countryCode: "GB"
 *                       name: "United Kingdom"
 *                   message: "Retrieved 249 available countries"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *       503:
 *         $ref: '#/components/responses/ServiceUnavailable'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  '/',
  asyncHandler(
    countriesController.getAvailableCountries.bind(countriesController)
  )
);

/**
 * @swagger
 * /countries/{countryCode}:
 *   get:
 *     summary: Get detailed information about a specific country
 *     description: |
 *       Retrieves comprehensive information about a specific country, including:
 *       - Border countries with detailed information
 *       - Historical population data suitable for charting
 *       - Country flag image URL
 *       - Data availability indicators
 *       
 *       **Data Sources**:
 *       - Date Nager API (borders)
 *       - Countries Now API (population, flag)
 *       
 *       **Resilience**: If some external APIs fail, partial data will be returned
 *       with availability indicators showing which data sources were successful.
 *       
 *       **Use Cases**:
 *       - Display detailed country profiles
 *       - Generate population charts
 *       - Show country relationships (borders)
 *       - Display country flags
 *     tags: [Countries]
 *     parameters:
 *       - $ref: '#/components/parameters/CountryCode'
     responses:
 *       200:
 *         description: Successfully retrieved country information
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/CountryInfo'
 *             examples:
 *               fullData:
 *                 summary: Complete data available
 *                 value:
 *                   success: true
 *                   data:
 *                     countryCode: "US"
 *                     name: "United States"
 *                     borderCountries:
 *                       - commonName: "Canada"
 *                         officialName: "Canada"
 *                         countryCode: "CA"
 *                         region: "Americas"
 *                       - commonName: "Mexico"
 *                         officialName: "United Mexican States"
 *                         countryCode: "MX"
 *                         region: "Americas"
 *                     populationData:
 *                       - year: 2020
 *                         value: 331900000
 *                       - year: 2021
 *                         value: 332400000
 *                       - year: 2022
 *                         value: 333300000
 *                     flagUrl: "https://countriesnow.space/images/flags/us.png"
 *                     dataAvailability:
 *                       borders: true
 *                       population: true
 *                       flag: true
 *                   message: "Retrieved information for United States"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *               partialData:
 *                 summary: Partial data (some APIs failed)
 *                 value:
 *                   success: true
 *                   data:
 *                     countryCode: "US"
 *                     name: "United States"
 *                     borderCountries: []
 *                     populationData:
 *                       - year: 2020
 *                         value: 331900000
 *                     flagUrl: ""
 *                     dataAvailability:
 *                       borders: false
 *                       population: true
 *                       flag: false
 *                   message: "Retrieved partial information for United States (some data sources unavailable)"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       503:
 *         $ref: '#/components/responses/ServiceUnavailable'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get('/:countryCode',
  CountriesController.validateCountryCode,
  handleValidationErrors,
  asyncHandler(countriesController.getCountryInfo.bind(countriesController))
);

// Apply error handling middleware
router.use(CountriesController.handleCountriesErrors);

export default router;
