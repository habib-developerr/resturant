import type { StorefrontPayload } from '../types.ts';

// Snapshot exported directly from the live database /api/storefront response.
// Used as a static fallback when the app is deployed without a live backend API (e.g. Netlify static deploy).
export const STOREFRONT_SNAPSHOT: StorefrontPayload = {
  "settings": {
    "id": 1,
    "restaurantName": "Atelier Hearth",
    "tagline": "Wood-fired seasonal kitchen & gathering table",
    "cityCountry": "[CITY, COUNTRY]",
    "logoUrl": "",
    "heroHeadline": "Wood-fired dining, crafted to order",
    "heroSubheadline": "Browse our seasonal menu, customize your meal, and send orders or table requests directly through WhatsApp.",
    "heroImageUrl": "/src/assets/images/hero_dining_spread_1798096884469.jpg",
    "aboutTitle": "Built around the hearth and the table",
    "aboutStory": "Sample placeholder story: Share your restaurant origin, kitchen ethos, local farm partnerships, and hospitality philosophy directly from Admin -> Content Management.",
    "chefName": "[Chef Name Placeholder]",
    "chefBio": "Sample placeholder bio: Introduce your executive chef, culinary training, and signature techniques from the Admin Dashboard.",
    "brandValues": [
      {
        "title": "Seasonal Sourcing",
        "description": "Daily produce and hearth-driven dishes updated as ingredients shift."
      },
      {
        "title": "Open Fire Cooking",
        "description": "Naturally fermented doughs, charred vegetables, and hand-cut meats."
      },
      {
        "title": "Direct Hospitality",
        "description": "Personal order confirmation and table bookings directly over WhatsApp."
      }
    ],
    "address": "[Street Address, City, Postal Code — Update in Admin Settings]",
    "mapEmbedUrl": "",
    "phone": "",
    "whatsappNumber": "",
    "email": "",
    "openingHours": [
      {
        "day": "Monday",
        "open": "11:30",
        "close": "22:00",
        "closed": false
      },
      {
        "day": "Tuesday",
        "open": "11:30",
        "close": "22:00",
        "closed": false
      },
      {
        "day": "Wednesday",
        "open": "11:30",
        "close": "22:00",
        "closed": false
      },
      {
        "day": "Thursday",
        "open": "11:30",
        "close": "22:30",
        "closed": false
      },
      {
        "day": "Friday",
        "open": "11:30",
        "close": "23:00",
        "closed": false
      },
      {
        "day": "Saturday",
        "open": "12:00",
        "close": "23:00",
        "closed": false
      },
      {
        "day": "Sunday",
        "open": "12:00",
        "close": "21:30",
        "closed": false
      }
    ],
    "holidaySchedule": "Update holiday hours in Admin Settings.",
    "socialLinks": {
      "tiktok": "",
      "facebook": "",
      "instagram": "",
      "tripadvisor": ""
    },
    "footerNote": "Orders and reservation requests are confirmed by restaurant staff. No automated online card charges occur on this site.",
    "seoTitle": "Atelier Hearth — Restaurant, Menu & WhatsApp Ordering",
    "seoDescription": "Explore our wood-fired kitchen menu, order directly for pickup or delivery via WhatsApp, and request table reservations.",
    "ogImageUrl": "",
    "pageSeoJson": {},
    "currencyCode": "USD",
    "currencySymbol": "$",
    "currencyDisplayEnabled": true,
    "supportedDisplayCurrencies": [
      {
        "code": "USD",
        "label": "US Dollar",
        "symbol": "$",
        "rateFromBase": 1
      },
      {
        "code": "EUR",
        "label": "Euro",
        "symbol": "€",
        "rateFromBase": 0.92
      },
      {
        "code": "GBP",
        "label": "British Pound",
        "symbol": "£",
        "rateFromBase": 0.79
      }
    ],
    "defaultLanguage": "en",
    "availableLanguages": [
      "en",
      "es",
      "fr",
      "ar"
    ],
    "loyaltyEnabled": true,
    "pointsPerCurrencyUnit": 1,
    "pointsRedemptionRate": 0.05,
    "minRedeemPoints": 50,
    "taxRatePercent": 8,
    "timezone": "UTC",
    "pickupEnabled": true,
    "deliveryEnabled": true,
    "maxGuestsPerSlot": 24,
    "acceptedPaymentMethods": [
      "Cash on Delivery",
      "Cash on Pickup"
    ],
    "whatsappOrderTemplate": "Hello {{restaurant_name}},\n\nI would like to place an order:\n*Order ID:* {{order_number}}\n*Type:* {{fulfillment_type}}\n*Name:* {{customer_name}}\n*Phone:* {{customer_phone}}\n{{address_line}}\n*Items:*\n{{items_list}}\n\nSubtotal: {{subtotal}}\nDiscount: {{discount}}\nTax: {{tax}}\nDelivery Fee: {{delivery_fee}}\n*Total: {{grand_total}}*\n*Payment:* {{payment_method}}\n{{notes_line}}\nPlease confirm when my order is accepted.",
    "whatsappReservationTemplate": "Hello {{restaurant_name}},\n\nI would like to request a table reservation:\n*Request ID:* {{reservation_code}}\n*Name:* {{customer_name}}\n*Phone:* {{customer_phone}}\n*Date:* {{date}}\n*Time:* {{time}}\n*Guests:* {{guest_count}}\n{{requests_line}}\nPlease confirm availability.",
    "isSampleNoticeVisible": true
  },
  "categories": [
    {
      "id": 1,
      "name": "Starters",
      "slug": "starters",
      "description": "Small plates and wood-oven flatbreads to begin.",
      "imageUrl": "/src/assets/images/dish_starter_burrata_1798096884516.jpg",
      "sortOrder": 1,
      "isActive": true
    },
    {
      "id": 2,
      "name": "Main Course",
      "slug": "main-course",
      "description": "Hearth-grilled proteins and seasonal plates.",
      "imageUrl": "/src/assets/images/dish_main_steak_1798096884077.jpg",
      "sortOrder": 2,
      "isActive": true
    },
    {
      "id": 3,
      "name": "Pizza",
      "slug": "pizza",
      "description": "48-hour naturally fermented sourdough pies.",
      "imageUrl": "/src/assets/images/dish_main_pizza_1798096884784.jpg",
      "sortOrder": 3,
      "isActive": true
    },
    {
      "id": 4,
      "name": "Desserts",
      "slug": "desserts",
      "description": "House-made patisserie and sweet finishes.",
      "imageUrl": "/src/assets/images/dish_dessert_tart_1798096885037.jpg",
      "sortOrder": 4,
      "isActive": true
    },
    {
      "id": 5,
      "name": "Drinks",
      "slug": "drinks",
      "description": "Craft botanical sodas, espresso, and cold infusions.",
      "imageUrl": "/src/assets/images/hero_dining_spread_1798096884469.jpg",
      "sortOrder": 5,
      "isActive": true
    }
  ],
  "menuItems": [
    {
      "id": 1,
      "categoryId": 1,
      "name": "Heirloom Burrata Plate",
      "slug": "heirloom-burrata-plate",
      "description": "Creamy burrata over roasted heirloom tomatoes, basil oil, cracked black pepper, and flaky sea salt. [Sample placeholder price]",
      "regularPrice": 14.5,
      "discountedPrice": null,
      "imageUrl": "/src/assets/images/dish_starter_burrata_1798096884516.jpg",
      "dietaryLabels": [
        "Vegetarian",
        "Gluten-Free"
      ],
      "allergens": [
        "Dairy"
      ],
      "isFeatured": true,
      "isPopular": true,
      "isAvailable": true,
      "isSoldOut": false,
      "trackStock": false,
      "sortOrder": 1,
      "isSamplePlaceholder": true,
      "categoryName": "Starters",
      "variants": [],
      "extras": [
        {
          "id": 6,
          "menuItemId": 1,
          "name": "Warm Sourdough Slices",
          "price": 3,
          "isAvailable": true,
          "sortOrder": 1
        }
      ],
      "customizationGroups": [
        {
          "id": 5,
          "menuItemId": 1,
          "name": "Accompaniments",
          "description": "Optional bread and oils",
          "isRequired": false,
          "minSelections": 0,
          "maxSelections": 2,
          "sortOrder": 1,
          "isActive": true,
          "options": [
            {
              "id": 15,
              "groupId": 5,
              "name": "Warm Sourdough Slices",
              "additionalPrice": 3,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 1
            },
            {
              "id": 16,
              "groupId": 5,
              "name": "Aged Balsamic Reduction",
              "additionalPrice": 1.5,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 2
            }
          ]
        }
      ]
    },
    {
      "id": 2,
      "categoryId": 1,
      "name": "Rosemary Hearth Flatbread",
      "slug": "rosemary-hearth-flatbread",
      "description": "Blistered sourdough flatbread brushed with roasted garlic oil, rosemary, and smoked sea salt. [Sample placeholder price]",
      "regularPrice": 9,
      "discountedPrice": null,
      "imageUrl": "/src/assets/images/hero_dining_spread_1798096884469.jpg",
      "dietaryLabels": [
        "Vegan"
      ],
      "allergens": [
        "Gluten"
      ],
      "isFeatured": false,
      "isPopular": true,
      "isAvailable": true,
      "isSoldOut": false,
      "trackStock": false,
      "sortOrder": 2,
      "isSamplePlaceholder": true,
      "categoryName": "Starters",
      "variants": [],
      "extras": [],
      "customizationGroups": []
    },
    {
      "id": 3,
      "categoryId": 2,
      "name": "Wood-Fired Ribeye",
      "slug": "wood-fired-ribeye",
      "description": "Char-seared ribeye served with blistered broccolini, roasted garlic bulb, and herb jus. [Sample placeholder price]",
      "regularPrice": 38,
      "discountedPrice": 34,
      "imageUrl": "/src/assets/images/dish_main_steak_1798096884077.jpg",
      "dietaryLabels": [
        "Gluten-Free"
      ],
      "allergens": [],
      "isFeatured": true,
      "isPopular": true,
      "isAvailable": true,
      "isSoldOut": false,
      "trackStock": false,
      "sortOrder": 3,
      "isSamplePlaceholder": true,
      "categoryName": "Main Course",
      "variants": [
        {
          "id": 1,
          "menuItemId": 3,
          "name": "Medium Rare",
          "priceDelta": 0,
          "isDefault": true,
          "sortOrder": 1
        },
        {
          "id": 2,
          "menuItemId": 3,
          "name": "Medium",
          "priceDelta": 0,
          "isDefault": false,
          "sortOrder": 2
        },
        {
          "id": 3,
          "menuItemId": 3,
          "name": "Large Cut (400g)",
          "priceDelta": 12,
          "isDefault": false,
          "sortOrder": 3
        }
      ],
      "extras": [
        {
          "id": 1,
          "menuItemId": 3,
          "name": "Black Peppercorn Sauce",
          "price": 3.5,
          "isAvailable": true,
          "sortOrder": 1
        },
        {
          "id": 2,
          "menuItemId": 3,
          "name": "Truffle Potato Purée",
          "price": 6,
          "isAvailable": true,
          "sortOrder": 2
        }
      ],
      "customizationGroups": [
        {
          "id": 3,
          "menuItemId": 3,
          "name": "Cooking Temperature",
          "description": "Required hearth finish preference",
          "isRequired": true,
          "minSelections": 1,
          "maxSelections": 1,
          "sortOrder": 1,
          "isActive": true,
          "options": [
            {
              "id": 8,
              "groupId": 3,
              "name": "Rare",
              "additionalPrice": 0,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 1
            },
            {
              "id": 9,
              "groupId": 3,
              "name": "Medium Rare",
              "additionalPrice": 0,
              "isDefault": true,
              "isAvailable": true,
              "sortOrder": 2
            },
            {
              "id": 10,
              "groupId": 3,
              "name": "Medium",
              "additionalPrice": 0,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 3
            },
            {
              "id": 11,
              "groupId": 3,
              "name": "Medium Well",
              "additionalPrice": 0,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 4
            }
          ]
        },
        {
          "id": 4,
          "menuItemId": 3,
          "name": "Sides & Sauces",
          "description": "Optional accompaniments (up to 3)",
          "isRequired": false,
          "minSelections": 0,
          "maxSelections": 3,
          "sortOrder": 2,
          "isActive": true,
          "options": [
            {
              "id": 12,
              "groupId": 4,
              "name": "Green Peppercorn Jus",
              "additionalPrice": 3.5,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 1
            },
            {
              "id": 13,
              "groupId": 4,
              "name": "Smoked Garlic Butter",
              "additionalPrice": 2.5,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 2
            },
            {
              "id": 14,
              "groupId": 4,
              "name": "Crispy Rosemary Potatoes",
              "additionalPrice": 5.5,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 3
            }
          ]
        }
      ]
    },
    {
      "id": 4,
      "categoryId": 3,
      "name": "Margherita Classica",
      "slug": "margherita-classica",
      "description": "Crushed plum tomatoes, fresh buffalo mozzarella, whole sweet basil, and extra virgin olive oil. [Sample placeholder price]",
      "regularPrice": 19.5,
      "discountedPrice": null,
      "imageUrl": "/src/assets/images/dish_main_pizza_1798096884784.jpg",
      "dietaryLabels": [
        "Vegetarian"
      ],
      "allergens": [
        "Gluten",
        "Dairy"
      ],
      "isFeatured": true,
      "isPopular": true,
      "isAvailable": true,
      "isSoldOut": false,
      "trackStock": false,
      "sortOrder": 4,
      "isSamplePlaceholder": true,
      "categoryName": "Pizza",
      "variants": [
        {
          "id": 4,
          "menuItemId": 4,
          "name": "12\" Regular",
          "priceDelta": 0,
          "isDefault": true,
          "sortOrder": 1
        },
        {
          "id": 5,
          "menuItemId": 4,
          "name": "16\" Sharing",
          "priceDelta": 7.5,
          "isDefault": false,
          "sortOrder": 2
        }
      ],
      "extras": [
        {
          "id": 3,
          "menuItemId": 4,
          "name": "Extra Buffalo Mozzarella",
          "price": 3.5,
          "isAvailable": true,
          "sortOrder": 1
        },
        {
          "id": 4,
          "menuItemId": 4,
          "name": "Chili Honey Drizzle",
          "price": 2,
          "isAvailable": true,
          "sortOrder": 2
        },
        {
          "id": 5,
          "menuItemId": 4,
          "name": "Roasted Mushrooms",
          "price": 2.5,
          "isAvailable": true,
          "sortOrder": 3
        }
      ],
      "customizationGroups": [
        {
          "id": 1,
          "menuItemId": 4,
          "name": "Pizza Size",
          "description": "Choose your crust size",
          "isRequired": true,
          "minSelections": 1,
          "maxSelections": 1,
          "sortOrder": 1,
          "isActive": true,
          "options": [
            {
              "id": 1,
              "groupId": 1,
              "name": "Small (10\")",
              "additionalPrice": 0,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 1
            },
            {
              "id": 2,
              "groupId": 1,
              "name": "Medium (12\")",
              "additionalPrice": 3,
              "isDefault": true,
              "isAvailable": true,
              "sortOrder": 2
            },
            {
              "id": 3,
              "groupId": 1,
              "name": "Large (16\")",
              "additionalPrice": 7.5,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 3
            }
          ]
        },
        {
          "id": 2,
          "menuItemId": 4,
          "name": "Extra Toppings & Sauces",
          "description": "Select up to 4 optional extras",
          "isRequired": false,
          "minSelections": 0,
          "maxSelections": 4,
          "sortOrder": 2,
          "isActive": true,
          "options": [
            {
              "id": 4,
              "groupId": 2,
              "name": "Extra Buffalo Mozzarella",
              "additionalPrice": 3.5,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 1
            },
            {
              "id": 5,
              "groupId": 2,
              "name": "Chili Honey Drizzle",
              "additionalPrice": 2,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 2
            },
            {
              "id": 6,
              "groupId": 2,
              "name": "Wood-Roasted Mushrooms",
              "additionalPrice": 2.5,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 3
            },
            {
              "id": 7,
              "groupId": 2,
              "name": "Truffle Garlic Aioli Dip",
              "additionalPrice": 2.25,
              "isDefault": false,
              "isAvailable": true,
              "sortOrder": 4
            }
          ]
        }
      ]
    },
    {
      "id": 5,
      "categoryId": 4,
      "name": "Dark Chocolate Ganache Tart",
      "slug": "dark-chocolate-ganache-tart",
      "description": "Crisp cocoa shell filled with 70% dark chocolate ganache, toasted hazelnuts, and sea salt flakes. [Sample placeholder price]",
      "regularPrice": 11.5,
      "discountedPrice": null,
      "imageUrl": "/src/assets/images/dish_dessert_tart_1798096885037.jpg",
      "dietaryLabels": [
        "Vegetarian"
      ],
      "allergens": [
        "Gluten",
        "Dairy",
        "Tree Nuts"
      ],
      "isFeatured": true,
      "isPopular": false,
      "isAvailable": true,
      "isSoldOut": false,
      "trackStock": false,
      "sortOrder": 5,
      "isSamplePlaceholder": true,
      "categoryName": "Desserts",
      "variants": [],
      "extras": [],
      "customizationGroups": []
    },
    {
      "id": 6,
      "categoryId": 5,
      "name": "Citrus Rosemary Spritz",
      "slug": "citrus-rosemary-spritz",
      "description": "House-pressed blood orange, charred rosemary syrup, and sparkling mineral water. [Sample placeholder price]",
      "regularPrice": 6.5,
      "discountedPrice": null,
      "imageUrl": "/src/assets/images/hero_dining_spread_1798096884469.jpg",
      "dietaryLabels": [
        "Vegan",
        "Gluten-Free"
      ],
      "allergens": [],
      "isFeatured": false,
      "isPopular": true,
      "isAvailable": true,
      "isSoldOut": false,
      "trackStock": false,
      "sortOrder": 6,
      "isSamplePlaceholder": true,
      "categoryName": "Drinks",
      "variants": [],
      "extras": [],
      "customizationGroups": []
    }
  ],
  "promotions": [],
  "deliveryZones": [
    {
      "id": 1,
      "name": "Central District (Sample Zone)",
      "description": "Replace with your verified neighborhood delivery zones in Admin.",
      "deliveryFee": 4,
      "minOrderAmount": 20,
      "freeDeliveryThreshold": 60,
      "estimatedMinutes": "30–45 min",
      "isActive": true,
      "sortOrder": 1
    },
    {
      "id": 2,
      "name": "Extended Area (Sample Zone)",
      "description": "Outer delivery coverage — edit fee & minimum in Admin.",
      "deliveryFee": 7.5,
      "minOrderAmount": 30,
      "freeDeliveryThreshold": 90,
      "estimatedMinutes": "45–60 min",
      "isActive": true,
      "sortOrder": 2
    }
  ],
  "gallery": [
    {
      "id": 1,
      "title": "Evening Dining Room",
      "caption": "Natural oak tables and limestone walls lit by the open hearth.",
      "imageUrl": "/src/assets/images/interior_dining_room_1798096885484.jpg",
      "category": "interior",
      "sortOrder": 1,
      "isActive": true
    },
    {
      "id": 2,
      "title": "Wood-Fired Table Spread",
      "caption": "Shared flatbreads, roasted seasonal produce, and seared cuts.",
      "imageUrl": "/src/assets/images/hero_dining_spread_1798096884469.jpg",
      "category": "atmosphere",
      "sortOrder": 2,
      "isActive": true
    },
    {
      "id": 3,
      "title": "Heirloom Burrata",
      "caption": "Cold-pressed olive oil and blistered market tomatoes.",
      "imageUrl": "/src/assets/images/dish_starter_burrata_1798096884516.jpg",
      "category": "food",
      "sortOrder": 3,
      "isActive": true
    },
    {
      "id": 4,
      "title": "Sourdough Crust",
      "caption": "Naturally leavened dough baked at high flame.",
      "imageUrl": "/src/assets/images/dish_main_pizza_1798096884784.jpg",
      "category": "food",
      "sortOrder": 4,
      "isActive": true
    }
  ],
  "reviews": []
} as StorefrontPayload;
