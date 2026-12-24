import crypto from 'crypto';
import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  customizationGroups,
  customizationOptions,
  deliveryZones,
  diningTables,
  galleryItems,
  ingredients,
  inventoryLogs,
  menuItemIngredients,
  menuItems,
  productExtras,
  productVariants,
  promotions,
  restaurantSettings,
} from './schema.ts';

const IMG_HERO = '/src/assets/images/hero_dining_spread_1798096884469.webp';
const IMG_BURRATA = '/src/assets/images/dish_starter_burrata_1798096884516.webp';
const IMG_STEAK = '/src/assets/images/dish_main_steak_1798096884077.webp';
const IMG_PIZZA = '/src/assets/images/dish_main_pizza_1798096884784.webp';
const IMG_TART = '/src/assets/images/dish_dessert_tart_1798096885037.webp';
const IMG_INTERIOR = '/src/assets/images/interior_dining_room_1798096885484.webp';

export async function ensureInitialCatalog() {
  try {
    // 1. Always ensure singleton settings row exists
    const settingsCount = await db.select({ value: count() }).from(restaurantSettings);
    if ((settingsCount[0]?.value ?? 0) === 0) {
      await db.insert(restaurantSettings).values({
        id: 1,
        restaurantName: 'Atelier Hearth',
        tagline: 'Wood-fired seasonal kitchen',
        cityCountry: '',
        logoUrl: '',
        heroHeadline: 'Wood-fired cooking, served daily',
        heroSubheadline:
          'Seasonal small plates, naturally leavened flatbreads, and hearth-grilled mains prepared to order for pickup, dine-in, or delivery.',
        heroImageUrl: IMG_HERO,
        aboutTitle: 'Built around the hearth',
        aboutStory:
          'Every service starts with live hardwood embers, long-fermented dough, and seasonal produce delivered from local growers.',
        chefName: '',
        chefBio: '',
        brandValues: [
          {
            title: 'Seasonal Produce',
            description: 'Menus shift with what is ripe and harvested each week.',
          },
          {
            title: 'Open Fire',
            description: 'Naturally fermented doughs, charred vegetables, and hand-cut meats.',
          },
          {
            title: 'Direct Service',
            description: 'Orders and table requests go straight to our kitchen and host stand.',
          },
        ],
        address: '',
        mapEmbedUrl: '',
        phone: '',
        whatsappNumber: '',
        email: '',
        openingHours: [
          { day: 'Monday', open: '11:30', close: '22:00', closed: false },
          { day: 'Tuesday', open: '11:30', close: '22:00', closed: false },
          { day: 'Wednesday', open: '11:30', close: '22:00', closed: false },
          { day: 'Thursday', open: '11:30', close: '22:30', closed: false },
          { day: 'Friday', open: '11:30', close: '23:00', closed: false },
          { day: 'Saturday', open: '12:00', close: '23:00', closed: false },
          { day: 'Sunday', open: '12:00', close: '21:30', closed: false },
        ],
        holidaySchedule: '',
        socialLinks: {
          instagram: '',
          facebook: '',
          tiktok: '',
          tripadvisor: '',
        },
        footerNote:
          'Orders and reservation requests are confirmed directly by restaurant staff.',
        seoTitle: 'Atelier Hearth — Wood-Fired Kitchen & Menu',
        seoDescription:
          'Seasonal wood-fired menu, direct ordering via WhatsApp, and table reservations.',
        currencyCode: 'USD',
        currencySymbol: '$',
        taxRatePercent: '8.00',
        timezone: 'UTC',
        pickupEnabled: true,
        deliveryEnabled: true,
        maxGuestsPerSlot: 24,
        acceptedPaymentMethods: ['Cash on Delivery', 'Cash on Pickup'],
        isSampleNoticeVisible: true,
      });
    }

    // 2. Seed sample categories & dishes only if categories table is completely empty
    const catCount = await db.select({ value: count() }).from(categories);
    if ((catCount[0]?.value ?? 0) === 0) {
      const insertedCats = await db
        .insert(categories)
        .values([
          {
            name: 'Starters',
            slug: 'starters',
            description: 'Small plates and wood-oven flatbreads to begin.',
            imageUrl: IMG_BURRATA,
            sortOrder: 1,
            isActive: true,
          },
          {
            name: 'Main Course',
            slug: 'main-course',
            description: 'Hearth-grilled proteins and seasonal plates.',
            imageUrl: IMG_STEAK,
            sortOrder: 2,
            isActive: true,
          },
          {
            name: 'Pizza',
            slug: 'pizza',
            description: '48-hour naturally fermented sourdough pies.',
            imageUrl: IMG_PIZZA,
            sortOrder: 3,
            isActive: true,
          },
          {
            name: 'Desserts',
            slug: 'desserts',
            description: 'House-made patisserie and sweet finishes.',
            imageUrl: IMG_TART,
            sortOrder: 4,
            isActive: true,
          },
          {
            name: 'Drinks',
            slug: 'drinks',
            description: 'Craft botanical sodas, espresso, and cold infusions.',
            imageUrl: IMG_HERO,
            sortOrder: 5,
            isActive: true,
          },
        ])
        .returning();

      const catBySlug = Object.fromEntries(insertedCats.map((c) => [c.slug, c.id]));

      const insertedItems = await db
        .insert(menuItems)
        .values([
          {
            categoryId: catBySlug['starters'],
            name: 'Heirloom Burrata Plate',
            slug: 'heirloom-burrata-plate',
            description:
              'Creamy burrata over roasted heirloom tomatoes, basil oil, cracked black pepper, and flaky sea salt. [Sample placeholder price]',
            regularPrice: '14.50',
            discountedPrice: null,
            imageUrl: IMG_BURRATA,
            dietaryLabels: ['Vegetarian', 'Gluten-Free'],
            allergens: ['Dairy'],
            isFeatured: true,
            isPopular: true,
            isAvailable: true,
            sortOrder: 1,
            isSamplePlaceholder: true,
          },
          {
            categoryId: catBySlug['starters'],
            name: 'Rosemary Hearth Flatbread',
            slug: 'rosemary-hearth-flatbread',
            description:
              'Blistered sourdough flatbread brushed with roasted garlic oil, rosemary, and smoked sea salt. [Sample placeholder price]',
            regularPrice: '9.00',
            discountedPrice: null,
            imageUrl: IMG_HERO,
            dietaryLabels: ['Vegan'],
            allergens: ['Gluten'],
            isFeatured: false,
            isPopular: true,
            isAvailable: true,
            sortOrder: 2,
            isSamplePlaceholder: true,
          },
          {
            categoryId: catBySlug['main-course'],
            name: 'Wood-Fired Ribeye',
            slug: 'wood-fired-ribeye',
            description:
              'Char-seared ribeye served with blistered broccolini, roasted garlic bulb, and herb jus. [Sample placeholder price]',
            regularPrice: '38.00',
            discountedPrice: '34.00',
            imageUrl: IMG_STEAK,
            dietaryLabels: ['Gluten-Free'],
            allergens: [],
            isFeatured: true,
            isPopular: true,
            isAvailable: true,
            sortOrder: 3,
            isSamplePlaceholder: true,
          },
          {
            categoryId: catBySlug['pizza'],
            name: 'Margherita Classica',
            slug: 'margherita-classica',
            description:
              'Crushed plum tomatoes, fresh buffalo mozzarella, whole sweet basil, and extra virgin olive oil. [Sample placeholder price]',
            regularPrice: '19.50',
            discountedPrice: null,
            imageUrl: IMG_PIZZA,
            dietaryLabels: ['Vegetarian'],
            allergens: ['Gluten', 'Dairy'],
            isFeatured: true,
            isPopular: true,
            isAvailable: true,
            sortOrder: 4,
            isSamplePlaceholder: true,
          },
          {
            categoryId: catBySlug['desserts'],
            name: 'Dark Chocolate Ganache Tart',
            slug: 'dark-chocolate-ganache-tart',
            description:
              'Crisp cocoa shell filled with 70% dark chocolate ganache, toasted hazelnuts, and sea salt flakes. [Sample placeholder price]',
            regularPrice: '11.50',
            discountedPrice: null,
            imageUrl: IMG_TART,
            dietaryLabels: ['Vegetarian'],
            allergens: ['Gluten', 'Dairy', 'Tree Nuts'],
            isFeatured: true,
            isPopular: false,
            isAvailable: true,
            sortOrder: 5,
            isSamplePlaceholder: true,
          },
          {
            categoryId: catBySlug['drinks'],
            name: 'Citrus Rosemary Spritz',
            slug: 'citrus-rosemary-spritz',
            description:
              'House-pressed blood orange, charred rosemary syrup, and sparkling mineral water. [Sample placeholder price]',
            regularPrice: '6.50',
            discountedPrice: null,
            imageUrl: IMG_HERO,
            dietaryLabels: ['Vegan', 'Gluten-Free'],
            allergens: [],
            isFeatured: false,
            isPopular: true,
            isAvailable: true,
            sortOrder: 6,
            isSamplePlaceholder: true,
          },
        ])
        .returning();

      const steak = insertedItems.find((i) => i.slug === 'wood-fired-ribeye');
      const pizza = insertedItems.find((i) => i.slug === 'margherita-classica');
      const burrata = insertedItems.find((i) => i.slug === 'heirloom-burrata-plate');

      if (steak) {
        await db.insert(productVariants).values([
          { menuItemId: steak.id, name: 'Medium Rare', priceDelta: '0', isDefault: true, sortOrder: 1 },
          { menuItemId: steak.id, name: 'Medium', priceDelta: '0', isDefault: false, sortOrder: 2 },
          { menuItemId: steak.id, name: 'Large Cut (400g)', priceDelta: '12.00', isDefault: false, sortOrder: 3 },
        ]);
        await db.insert(productExtras).values([
          { menuItemId: steak.id, name: 'Black Peppercorn Sauce', price: '3.50', isAvailable: true, sortOrder: 1 },
          { menuItemId: steak.id, name: 'Truffle Potato Purée', price: '6.00', isAvailable: true, sortOrder: 2 },
        ]);
      }

      if (pizza) {
        await db.insert(productVariants).values([
          { menuItemId: pizza.id, name: '12" Regular', priceDelta: '0', isDefault: true, sortOrder: 1 },
          { menuItemId: pizza.id, name: '16" Sharing', priceDelta: '7.50', isDefault: false, sortOrder: 2 },
        ]);
        await db.insert(productExtras).values([
          { menuItemId: pizza.id, name: 'Extra Buffalo Mozzarella', price: '3.50', isAvailable: true, sortOrder: 1 },
          { menuItemId: pizza.id, name: 'Chili Honey Drizzle', price: '2.00', isAvailable: true, sortOrder: 2 },
          { menuItemId: pizza.id, name: 'Roasted Mushrooms', price: '2.50', isAvailable: true, sortOrder: 3 },
        ]);
      }

      if (burrata) {
        await db.insert(productExtras).values([
          { menuItemId: burrata.id, name: 'Warm Sourdough Slices', price: '3.00', isAvailable: true, sortOrder: 1 },
        ]);
      }
    }

    // 3. Seed default delivery zone if empty
    const zoneCount = await db.select({ value: count() }).from(deliveryZones);
    if ((zoneCount[0]?.value ?? 0) === 0) {
      await db.insert(deliveryZones).values([
        {
          name: 'Central District (Sample Zone)',
          description: 'Replace with your verified neighborhood delivery zones in Admin.',
          deliveryFee: '4.00',
          minOrderAmount: '20.00',
          freeDeliveryThreshold: '60.00',
          estimatedMinutes: '30–45 min',
          isActive: true,
          sortOrder: 1,
        },
        {
          name: 'Extended Area (Sample Zone)',
          description: 'Outer delivery coverage — edit fee & minimum in Admin.',
          deliveryFee: '7.50',
          minOrderAmount: '30.00',
          freeDeliveryThreshold: '90.00',
          estimatedMinutes: '45–60 min',
          isActive: true,
          sortOrder: 2,
        },
      ]);
    }

    // 4. Seed gallery if empty
    const galCount = await db.select({ value: count() }).from(galleryItems);
    if ((galCount[0]?.value ?? 0) === 0) {
      await db.insert(galleryItems).values([
        {
          title: 'Evening Dining Room',
          caption: 'Natural oak tables and limestone walls lit by the open hearth.',
          imageUrl: IMG_INTERIOR,
          category: 'interior',
          sortOrder: 1,
          isActive: true,
        },
        {
          title: 'Wood-Fired Table Spread',
          caption: 'Shared flatbreads, roasted seasonal produce, and seared cuts.',
          imageUrl: IMG_HERO,
          category: 'atmosphere',
          sortOrder: 2,
          isActive: true,
        },
        {
          title: 'Heirloom Burrata',
          caption: 'Cold-pressed olive oil and blistered market tomatoes.',
          imageUrl: IMG_BURRATA,
          category: 'food',
          sortOrder: 3,
          isActive: true,
        },
        {
          title: 'Sourdough Crust',
          caption: 'Naturally leavened dough baked at high flame.',
          imageUrl: IMG_PIZZA,
          category: 'food',
          sortOrder: 4,
          isActive: true,
        },
      ]);
    }

    // 5. Seed one editable sample promotion notice if empty
    const promoCount = await db.select({ value: count() }).from(promotions);
    if ((promoCount[0]?.value ?? 0) === 0) {
      await db.insert(promotions).values({
        title: 'Sample Offer: Edit or disable inside Admin Promotions',
        description:
          'Configure percentage discounts, fixed amounts, happy hour windows, or limited-use coupon codes directly in your dashboard.',
        promoType: 'percentage',
        discountValue: '10.00',
        minOrderAmount: '40.00',
        isActive: false, // Disabled by default so no fake discount runs unapproved
        bannerEnabled: false,
      });
    }

    // 6. Seed customization groups & options idempotently if empty
    const cgCount = await db.select({ value: count() }).from(customizationGroups);
    if ((cgCount[0]?.value ?? 0) === 0) {
      const [pizza] = await db
        .select()
        .from(menuItems)
        .where(eq(menuItems.slug, 'margherita-classica'))
        .limit(1);
      const [steak] = await db
        .select()
        .from(menuItems)
        .where(eq(menuItems.slug, 'wood-fired-ribeye'))
        .limit(1);
      const [burrata] = await db
        .select()
        .from(menuItems)
        .where(eq(menuItems.slug, 'heirloom-burrata-plate'))
        .limit(1);

      if (pizza) {
        const [sizeGroup] = await db
          .insert(customizationGroups)
          .values({
            menuItemId: pizza.id,
            name: 'Pizza Size',
            description: 'Choose your crust size',
            isRequired: true,
            minSelections: 1,
            maxSelections: 1,
            sortOrder: 1,
            isActive: true,
          })
          .returning();
        await db.insert(customizationOptions).values([
          { groupId: sizeGroup.id, name: 'Small (10")', additionalPrice: '0.00', isDefault: false, isAvailable: true, sortOrder: 1 },
          { groupId: sizeGroup.id, name: 'Medium (12")', additionalPrice: '3.00', isDefault: true, isAvailable: true, sortOrder: 2 },
          { groupId: sizeGroup.id, name: 'Large (16")', additionalPrice: '7.50', isDefault: false, isAvailable: true, sortOrder: 3 },
        ]);

        const [toppingGroup] = await db
          .insert(customizationGroups)
          .values({
            menuItemId: pizza.id,
            name: 'Extra Toppings & Sauces',
            description: 'Select up to 4 optional extras',
            isRequired: false,
            minSelections: 0,
            maxSelections: 4,
            sortOrder: 2,
            isActive: true,
          })
          .returning();
        await db.insert(customizationOptions).values([
          { groupId: toppingGroup.id, name: 'Extra Buffalo Mozzarella', additionalPrice: '3.50', isDefault: false, isAvailable: true, sortOrder: 1 },
          { groupId: toppingGroup.id, name: 'Chili Honey Drizzle', additionalPrice: '2.00', isDefault: false, isAvailable: true, sortOrder: 2 },
          { groupId: toppingGroup.id, name: 'Wood-Roasted Mushrooms', additionalPrice: '2.50', isDefault: false, isAvailable: true, sortOrder: 3 },
          { groupId: toppingGroup.id, name: 'Truffle Garlic Aioli Dip', additionalPrice: '2.25', isDefault: false, isAvailable: true, sortOrder: 4 },
        ]);
      }

      if (steak) {
        const [donenessGroup] = await db
          .insert(customizationGroups)
          .values({
            menuItemId: steak.id,
            name: 'Cooking Temperature',
            description: 'Required hearth finish preference',
            isRequired: true,
            minSelections: 1,
            maxSelections: 1,
            sortOrder: 1,
            isActive: true,
          })
          .returning();
        await db.insert(customizationOptions).values([
          { groupId: donenessGroup.id, name: 'Rare', additionalPrice: '0.00', isDefault: false, isAvailable: true, sortOrder: 1 },
          { groupId: donenessGroup.id, name: 'Medium Rare', additionalPrice: '0.00', isDefault: true, isAvailable: true, sortOrder: 2 },
          { groupId: donenessGroup.id, name: 'Medium', additionalPrice: '0.00', isDefault: false, isAvailable: true, sortOrder: 3 },
          { groupId: donenessGroup.id, name: 'Medium Well', additionalPrice: '0.00', isDefault: false, isAvailable: true, sortOrder: 4 },
        ]);

        const [sauceGroup] = await db
          .insert(customizationGroups)
          .values({
            menuItemId: steak.id,
            name: 'Sides & Sauces',
            description: 'Optional accompaniments (up to 3)',
            isRequired: false,
            minSelections: 0,
            maxSelections: 3,
            sortOrder: 2,
            isActive: true,
          })
          .returning();
        await db.insert(customizationOptions).values([
          { groupId: sauceGroup.id, name: 'Green Peppercorn Jus', additionalPrice: '3.50', isDefault: false, isAvailable: true, sortOrder: 1 },
          { groupId: sauceGroup.id, name: 'Smoked Garlic Butter', additionalPrice: '2.50', isDefault: false, isAvailable: true, sortOrder: 2 },
          { groupId: sauceGroup.id, name: 'Crispy Rosemary Potatoes', additionalPrice: '5.50', isDefault: false, isAvailable: true, sortOrder: 3 },
        ]);
      }

      if (burrata) {
        const [breadGroup] = await db
          .insert(customizationGroups)
          .values({
            menuItemId: burrata.id,
            name: 'Accompaniments',
            description: 'Optional bread and oils',
            isRequired: false,
            minSelections: 0,
            maxSelections: 2,
            sortOrder: 1,
            isActive: true,
          })
          .returning();
        await db.insert(customizationOptions).values([
          { groupId: breadGroup.id, name: 'Warm Sourdough Slices', additionalPrice: '3.00', isDefault: false, isAvailable: true, sortOrder: 1 },
          { groupId: breadGroup.id, name: 'Aged Balsamic Reduction', additionalPrice: '1.50', isDefault: false, isAvailable: true, sortOrder: 2 },
        ]);
      }
    }

    // 7. Seed realistic sample ingredients & recipe links idempotently
    const ingCount = await db.select({ value: count() }).from(ingredients);
    if ((ingCount[0]?.value ?? 0) === 0) {
      const insertedIngs = await db
        .insert(ingredients)
        .values([
          { name: 'Sourdough Dough Balls', unit: 'pcs', stockQuantity: '45.00', lowStockThreshold: '12.00', costPerUnit: '0.85' },
          { name: 'Buffalo Mozzarella', unit: 'g', stockQuantity: '2400.00', lowStockThreshold: '600.00', costPerUnit: '0.03' },
          { name: 'Heirloom Tomatoes', unit: 'g', stockQuantity: '1800.00', lowStockThreshold: '500.00', costPerUnit: '0.01' },
          { name: 'Prime Ribeye Cut (300g)', unit: 'pcs', stockQuantity: '8.00', lowStockThreshold: '10.00', costPerUnit: '11.50' },
          { name: 'Dark Chocolate Ganache', unit: 'g', stockQuantity: '950.00', lowStockThreshold: '250.00', costPerUnit: '0.04' },
          { name: 'Burrata Cheese', unit: 'pcs', stockQuantity: '16.00', lowStockThreshold: '6.00', costPerUnit: '2.80' },
        ])
        .returning();

      const byName = new Map(insertedIngs.map((i) => [i.name, i.id]));
      const allMenu = await db.select().from(menuItems);
      const pizza = allMenu.find((m) => m.slug === 'margherita-classica');
      const steak = allMenu.find((m) => m.slug === 'wood-fired-ribeye');
      const burrata = allMenu.find((m) => m.slug === 'heirloom-burrata-plate');
      const tart = allMenu.find((m) => m.slug === 'dark-chocolate-ganache-tart');

      const links: { menuItemId: number; ingredientId: number; quantityRequired: string }[] = [];
      if (pizza && byName.has('Sourdough Dough Balls') && byName.has('Buffalo Mozzarella')) {
        links.push(
          { menuItemId: pizza.id, ingredientId: byName.get('Sourdough Dough Balls')!, quantityRequired: '1.00' },
          { menuItemId: pizza.id, ingredientId: byName.get('Buffalo Mozzarella')!, quantityRequired: '125.00' }
        );
      }
      if (steak && byName.has('Prime Ribeye Cut (300g)')) {
        links.push({ menuItemId: steak.id, ingredientId: byName.get('Prime Ribeye Cut (300g)')!, quantityRequired: '1.00' });
      }
      if (burrata && byName.has('Burrata Cheese') && byName.has('Heirloom Tomatoes')) {
        links.push(
          { menuItemId: burrata.id, ingredientId: byName.get('Burrata Cheese')!, quantityRequired: '1.00' },
          { menuItemId: burrata.id, ingredientId: byName.get('Heirloom Tomatoes')!, quantityRequired: '150.00' }
        );
      }
      if (tart && byName.has('Dark Chocolate Ganache')) {
        links.push({ menuItemId: tart.id, ingredientId: byName.get('Dark Chocolate Ganache')!, quantityRequired: '90.00' });
      }
      if (links.length > 0) {
        await db.insert(menuItemIngredients).values(links);
      }

      await db.insert(inventoryLogs).values(
        insertedIngs.map((ing) => ({
          ingredientId: ing.id,
          changeAmount: ing.stockQuantity,
          reason: 'Initial pantry stock setup',
          orderNumber: '',
          createdBy: 'system',
        }))
      );
    }

    // 8. Seed sample dining tables with opaque QR tokens idempotently
    const tableCount = await db.select({ value: count() }).from(diningTables);
    if ((tableCount[0]?.value ?? 0) === 0) {
      await db.insert(diningTables).values([
        { tableNumber: 'T1', label: 'Window Booth', seats: 2, qrToken: crypto.randomBytes(12).toString('base64url'), isActive: true },
        { tableNumber: 'T2', label: 'Main Hearth Side', seats: 4, qrToken: crypto.randomBytes(12).toString('base64url'), isActive: true },
        { tableNumber: 'T3', label: 'Courtyard Terrace', seats: 4, qrToken: crypto.randomBytes(12).toString('base64url'), isActive: true },
        { tableNumber: 'T4', label: 'Chef’s Gathering Table', seats: 8, qrToken: crypto.randomBytes(12).toString('base64url'), isActive: true },
      ]);
    }
  } catch (error) {
    console.error('Initial catalog setup error:', error);
    throw new Error('Failed to initialize restaurant catalog.', { cause: error });
  }
}
