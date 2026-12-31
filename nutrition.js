// MAYA nutrition engine, shared by the PC (require) and the phone app (classic script → globalThis.MayaNutrition).
// Reads a meal the way you say it ("100 g quinoa with 200 g chicken, one B12 tablet"), finds each food, and works
// out its nutrients. Values are per 100 g of food as eaten (cooked unless the name says raw or dry), typical values
// based on USDA FoodData Central (public domain) reference foods; home-style dishes are estimates (est). Your own
// foods and supplements (from their labels) come first when matching.
(function (root) {
  'use strict';

  const NUTRIENTS = [
    // key, name, unit, group, target man, target woman, kind ('goal' = reach it, 'limit' = stay under, 'info' = no target)
    ['kcal', 'Calories', 'kcal', 'macro', 2400, 1900, 'goal'],
    ['protein', 'Protein', 'g', 'macro', 150, 150, 'goal'],
    ['carbs', 'Carbohydrates', 'g', 'macro', null, null, 'info'],
    ['fat', 'Fat', 'g', 'macro', null, null, 'info'],
    ['fibre', 'Fibre', 'g', 'macro', 38, 25, 'goal'],
    ['sugar', 'Sugars', 'g', 'macro', null, null, 'info'],
    ['satfat', 'Saturated fat', 'g', 'macro', 25, 20, 'limit'],
    ['sodium', 'Sodium', 'mg', 'mineral', 2300, 2300, 'limit'],
    ['potassium', 'Potassium', 'mg', 'mineral', 3400, 2600, 'goal'],
    ['calcium', 'Calcium', 'mg', 'mineral', 1000, 1000, 'goal'],
    ['iron', 'Iron', 'mg', 'mineral', 8, 18, 'goal'],
    ['magnesium', 'Magnesium', 'mg', 'mineral', 420, 320, 'goal'],
    ['zinc', 'Zinc', 'mg', 'mineral', 11, 8, 'goal'],
    ['vitA', 'Vitamin A', 'mcg', 'vitamin', 900, 700, 'goal'],
    ['vitC', 'Vitamin C', 'mg', 'vitamin', 90, 75, 'goal'],
    ['vitD', 'Vitamin D', 'mcg', 'vitamin', 15, 15, 'goal'],
    ['vitE', 'Vitamin E', 'mg', 'vitamin', 15, 15, 'goal'],
    ['vitK', 'Vitamin K', 'mcg', 'vitamin', 120, 90, 'goal'],
    ['b1', 'Thiamin (B1)', 'mg', 'vitamin', 1.2, 1.1, 'goal'],
    ['b2', 'Riboflavin (B2)', 'mg', 'vitamin', 1.3, 1.1, 'goal'],
    ['b3', 'Niacin (B3)', 'mg', 'vitamin', 16, 14, 'goal'],
    ['b6', 'Vitamin B6', 'mg', 'vitamin', 1.3, 1.3, 'goal'],
    ['folate', 'Folate', 'mcg', 'vitamin', 400, 400, 'goal'],
    ['b12', 'Vitamin B12', 'mcg', 'vitamin', 2.4, 2.4, 'goal'],
    ['omega3', 'Omega-3', 'g', 'other', 1.6, 1.1, 'goal'],
    ['cholesterol', 'Cholesterol', 'mg', 'other', null, null, 'info'],
    ['selenium', 'Selenium', 'mcg', 'mineral', 55, 55, 'goal'],
    ['phosphorus', 'Phosphorus', 'mg', 'mineral', 700, 700, 'goal'],
  ].map(([key, name, unit, group, man, woman, kind]) => ({ key, name, unit, group, man, woman, kind }));
  const KEYS = NUTRIENTS.map((n) => n.key);

  // name, aliases, { unit: grams per piece, cup, tbsp, raw: eaten raw by default, dry: the plain word means dry, est }, values per 100 g in KEYS order
  const F = (name, aliases, o, v) => ({ name, aliases, ...o, v });
    // per 100 g, nutrients by name (unlisted ones are 0)
  const N_ = (name, aliases, o, n) => ({ name, aliases, ...o, v: KEYS.map((k) => n[k] || 0) });
const FOODS = [
    F('Quinoa, cooked', ['quinoa', 'cooked quinoa'], { cup: 185 }, [120, 4.4, 21.3, 1.9, 2.8, 0.9, 0.23, 7, 172, 17, 1.5, 64, 1.1, 0, 0, 0, 0.63, 0, 0.11, 0.11, 0.41, 0.12, 42, 0, 0.09, 0, 2.8, 152]),
    F('Quinoa, dry', ['raw quinoa', 'dry quinoa', 'uncooked quinoa'], { cup: 170 }, [368, 14.1, 64.2, 6.1, 7, 0, 0.7, 5, 563, 47, 4.6, 197, 3.1, 1, 0, 0, 2.4, 0, 0.36, 0.32, 1.52, 0.49, 184, 0, 0.26, 0, 8.5, 457]),
    F('Chicken breast, cooked', ['chicken', 'chicken breast', 'grilled chicken', 'roast chicken', 'boiled chicken'], {}, [165, 31, 0, 3.6, 0, 0, 1, 74, 256, 15, 1, 29, 1, 6, 0, 0.1, 0.27, 0.3, 0.07, 0.11, 13.7, 0.6, 4, 0.34, 0.03, 85, 27.6, 228]),
    F('Chicken breast, raw', ['raw chicken', 'raw chicken breast', 'uncooked chicken'], {}, [120, 22.5, 0, 2.6, 0, 0, 0.6, 45, 334, 5, 0.4, 28, 0.7, 9, 0, 0.1, 0.2, 0, 0.09, 0.15, 9.6, 0.8, 4, 0.2, 0.03, 73, 22.8, 213]),
    F('Chicken thigh, cooked', ['chicken thigh', 'chicken thighs', 'chicken leg'], {}, [209, 26, 0, 10.9, 0, 0, 3, 88, 269, 12, 1.3, 23, 2.4, 18, 0, 0.1, 0.2, 2.2, 0.07, 0.21, 6.5, 0.4, 8, 0.4, 0.1, 141, 23, 194]),
    F('Turkey breast, cooked', ['turkey', 'turkey breast'], {}, [147, 30.1, 0, 2.1, 0, 0, 0.6, 99, 249, 9, 0.7, 32, 1.4, 0, 0, 0.1, 0.1, 0, 0.04, 0.13, 11.8, 0.81, 6, 0.4, 0.03, 80, 30.2, 230]),
    F('Ground beef, cooked', ['beef', 'ground beef', 'minced beef', 'beef mince'], {}, [250, 25.9, 0, 15.4, 0, 0, 5.9, 72, 318, 18, 2.6, 21, 6.3, 0, 0, 0.1, 0.4, 1.3, 0.05, 0.16, 5.4, 0.36, 9, 2.64, 0.05, 88, 21.6, 196]),
    F('Goat / mutton, cooked', ['mutton', 'goat', 'goat meat', 'mutton curry'], {}, [143, 27.1, 0, 3, 0, 0, 0.93, 86, 405, 17, 3.73, 25, 5.27, 0, 0, 0, 0.4, 0, 0.09, 0.61, 3.95, 0.3, 5, 1.19, 0.03, 75, 11.8, 201]),
    F('Salmon, cooked', ['salmon'], {}, [206, 22.1, 0, 12.4, 0, 0, 2.5, 61, 384, 15, 0.34, 30, 0.43, 69, 3.7, 13.1, 1.1, 0.5, 0.34, 0.14, 8, 0.65, 34, 2.8, 2.3, 63, 41.4, 252]),
    F('Tuna, canned in water', ['tuna', 'canned tuna'], { unit: 120 }, [116, 25.5, 0, 0.8, 0, 0, 0.23, 247, 237, 11, 1.53, 27, 0.77, 17, 0, 1.7, 0.33, 0.1, 0.03, 0.07, 13.3, 0.35, 4, 2.99, 0.27, 30, 80.4, 163]),
    F('Tilapia, cooked', ['tilapia', 'white fish', 'fish'], {}, [128, 26.2, 0, 2.7, 0, 0, 0.9, 56, 380, 14, 0.69, 34, 0.41, 0, 0, 3.7, 0.8, 1.4, 0.09, 0.07, 4.7, 0.12, 6, 1.86, 0.2, 57, 54.4, 204]),
    F('Shrimp, cooked', ['shrimp', 'prawns', 'prawn'], {}, [99, 24, 0.2, 0.3, 0, 0, 0.08, 111, 259, 70, 0.51, 39, 1.64, 0, 0, 0, 1.4, 0.3, 0.03, 0.02, 2.6, 0.1, 19, 1.66, 0.3, 189, 39.6, 237]),
    F('Sardines, canned in oil', ['sardines', 'sardine'], { unit: 12 }, [208, 24.6, 0, 11.5, 0, 0, 1.5, 307, 397, 382, 2.92, 39, 1.31, 32, 0, 4.8, 2.04, 2.6, 0.08, 0.23, 5.25, 0.17, 10, 8.94, 1.5, 142, 52.7, 490]),
    F('Egg', ['egg', 'eggs', 'boiled egg', 'boiled eggs', 'scrambled eggs', 'fried egg'], { unit: 50 }, [155, 12.6, 1.1, 10.6, 0, 1.1, 3.3, 124, 126, 50, 1.2, 10, 1.05, 149, 0, 2.2, 1.03, 0.3, 0.07, 0.51, 0.06, 0.12, 44, 1.11, 0.1, 373, 30.8, 172]),
    F('Egg white', ['egg white', 'egg whites'], { unit: 33, cup: 243 }, [52, 10.9, 0.7, 0.2, 0, 0.7, 0, 166, 163, 7, 0.08, 11, 0.03, 0, 0, 0, 0, 0, 0, 0.44, 0.1, 0, 4, 0.09, 0, 0, 20, 15]),
    F('Tofu, firm', ['tofu'], {}, [144, 17.3, 2.8, 8.7, 2.3, 0.6, 1.3, 14, 237, 683, 2.66, 58, 1.57, 9, 0.2, 0, 0.01, 2.4, 0.16, 0.1, 0.38, 0.09, 29, 0, 0.58, 0, 17.4, 190]),
    F('Paneer', ['paneer', 'cottage cheese indian'], { est: true }, [321, 25, 3.6, 25, 0, 2.6, 16, 18, 100, 480, 0.2, 30, 3, 200, 0, 0.3, 0.5, 2, 0.03, 0.3, 0.1, 0.07, 20, 0.8, 0.2, 80, 14, 300]),
    F('Lentils, boiled', ['lentils', 'boiled lentils', 'lentil'], { cup: 198, katori: 150 }, [116, 9, 20.1, 0.4, 7.9, 1.8, 0.05, 2, 369, 19, 3.33, 36, 1.27, 0, 1.5, 0, 0.11, 1.7, 0.17, 0.07, 1.06, 0.18, 181, 0, 0.04, 0, 2.8, 180]),
    F('Chickpeas, boiled', ['chickpeas', 'boiled chickpeas', 'garbanzo'], { cup: 164, katori: 150 }, [164, 8.9, 27.4, 2.6, 7.6, 4.8, 0.27, 7, 291, 49, 2.89, 48, 1.53, 1, 1.3, 0, 0.35, 4, 0.12, 0.06, 0.53, 0.14, 172, 0, 0.04, 0, 3.7, 168]),
    F('Kidney beans, boiled', ['kidney beans', 'red beans', 'boiled rajma'], { cup: 177, katori: 150 }, [127, 8.7, 22.8, 0.5, 6.4, 0.3, 0.07, 1, 405, 35, 2.22, 42, 1, 0, 1.2, 0, 0.03, 8.4, 0.16, 0.06, 0.58, 0.12, 130, 0, 0.17, 0, 1.2, 142]),
    F('Black beans, cooked', ['black beans'], { cup: 172 }, [132, 8.9, 23.7, 0.5, 8.7, 0.3, 0.14, 1, 355, 27, 2.1, 70, 1.12, 0, 0, 0, 0.87, 3.3, 0.24, 0.06, 0.5, 0.07, 149, 0, 0.1, 0, 1.2, 140]),
    F('Hummus', ['hummus'], { tbsp: 15 }, [166, 7.9, 14.3, 9.6, 6, 0.3, 1.4, 379, 228, 38, 2.44, 71, 1.83, 1, 0, 0, 0.75, 3, 0.18, 0.06, 0.58, 0.4, 83, 0, 0.17, 0, 2.4, 176]),
    F('White rice, cooked (per 100 g)', ['cooked white rice'], { cup: 158, katori: 150 }, [130, 2.7, 28.2, 0.3, 0.4, 0.05, 0.08, 1, 35, 10, 0.2, 12, 0.5, 0, 0, 0, 0.04, 0, 0.02, 0.01, 0.4, 0.09, 3, 0, 0.01, 0, 7.5, 43]),
    F('Brown rice, cooked', ['brown rice'], { cup: 195, katori: 150 }, [123, 2.7, 25.6, 1, 1.6, 0.2, 0.26, 4, 86, 3, 0.6, 39, 0.7, 0, 0, 0, 0.17, 0.2, 0.18, 0.07, 2.6, 0.12, 9, 0, 0.01, 0, 5.8, 103]),
    F('Pasta, cooked', ['pasta', 'spaghetti', 'penne', 'macaroni', 'noodles'], { cup: 140 }, [158, 5.8, 30.9, 0.9, 1.8, 0.6, 0.17, 1, 44, 7, 1.28, 18, 0.51, 0, 0, 0, 0.06, 0.1, 0.27, 0.14, 1.68, 0.05, 107, 0, 0.02, 0, 26.4, 58]),
    F('Oats, dry', ['oats', 'rolled oats', 'oatmeal dry', 'dry oats', 'raw oats'], { dry: true, cup: 81 }, [379, 13.2, 67.7, 6.5, 10.1, 1, 1.1, 6, 362, 52, 4.3, 138, 3.6, 0, 0, 0, 0.42, 2, 0.46, 0.16, 1.1, 0.1, 32, 0, 0.1, 0, 28.9, 410]),
    F('Oatmeal, cooked with water', ['oatmeal', 'porridge', 'cooked oats'], { cup: 234 }, [71, 2.5, 12, 1.5, 1.7, 0.3, 0.3, 4, 70, 9, 0.9, 27, 1, 0, 0, 0, 0.08, 0.3, 0.08, 0.02, 0.23, 0.01, 6, 0, 0.02, 0, 5.4, 77]),
    F('Whole-wheat bread', ['bread', 'brown bread', 'whole wheat bread', 'toast'], { unit: 32 }, [252, 12.4, 42.7, 3.5, 6, 4.4, 0.7, 450, 250, 161, 2.47, 76, 1.8, 0, 0, 0, 0.35, 7.8, 0.4, 0.17, 4.4, 0.21, 42, 0, 0.08, 0, 25.8, 212]),
    F('White bread', ['white bread'], { unit: 28 }, [266, 8.9, 49, 3.3, 2.7, 5.7, 0.7, 490, 115, 151, 3.6, 23, 0.74, 0, 0, 0, 0.22, 0.2, 0.5, 0.3, 4.8, 0.08, 170, 0, 0.05, 0, 17, 98]),
    F('Potato, boiled', ['potato', 'potatoes', 'aloo', 'boiled potato'], { unit: 170 }, [86, 1.7, 20, 0.1, 1.8, 0.9, 0.03, 5, 328, 8, 0.31, 20, 0.27, 0, 7.4, 0, 0.01, 2.1, 0.1, 0.02, 1.31, 0.27, 9, 0, 0.01, 0, 0.3, 40]),
    F('Sweet potato, baked', ['sweet potato', 'sweet potatoes'], { unit: 130 }, [90, 2, 20.7, 0.2, 3.3, 6.5, 0.05, 36, 475, 38, 0.69, 27, 0.32, 961, 19.6, 0, 0.71, 2.3, 0.11, 0.11, 1.49, 0.29, 6, 0, 0, 0, 0.2, 54]),
    F('Corn, cooked', ['corn', 'sweet corn', 'corn on the cob'], { cup: 145, unit: 100 }, [96, 3.4, 21, 1.5, 2.4, 4.5, 0.2, 1, 218, 3, 0.45, 26, 0.62, 9, 5.5, 0, 0.09, 0.4, 0.09, 0.06, 1.68, 0.14, 23, 0, 0.02, 0, 0.2, 77]),
    F('Green peas, cooked', ['peas', 'green peas', 'matar'], { cup: 160 }, [84, 5.4, 15.6, 0.2, 5.5, 5.9, 0.04, 3, 271, 27, 1.54, 39, 1.19, 40, 14.2, 0, 0.14, 25.9, 0.26, 0.15, 2.02, 0.22, 63, 0, 0.02, 0, 1.9, 117]),
    F('Broccoli, cooked', ['broccoli'], { cup: 156 }, [35, 2.4, 7.2, 0.4, 3.3, 1.4, 0.08, 41, 293, 40, 0.67, 21, 0.45, 77, 64.9, 0, 1.45, 141, 0.06, 0.12, 0.55, 0.2, 108, 0, 0.12, 0, 1.6, 67]),
    F('Cauliflower, cooked', ['cauliflower', 'gobi'], { cup: 124 }, [23, 1.8, 4.1, 0.5, 2.3, 2.1, 0.07, 15, 142, 16, 0.32, 9, 0.17, 1, 44.3, 0, 0.07, 13.8, 0.04, 0.05, 0.41, 0.17, 44, 0, 0.17, 0, 0.6, 32]),
    F('Spinach, cooked', ['spinach', 'palak', 'cooked spinach'], { cup: 180 }, [23, 3, 3.8, 0.3, 2.4, 0.4, 0.04, 70, 466, 136, 3.57, 87, 0.76, 524, 9.8, 0, 2.08, 494, 0.1, 0.24, 0.49, 0.24, 146, 0, 0.1, 0, 1.5, 56]),
    F('Spinach, raw', ['raw spinach', 'baby spinach', 'spinach salad'], { raw: true, cup: 30 }, [23, 2.9, 3.6, 0.4, 2.2, 0.4, 0.06, 79, 558, 99, 2.71, 79, 0.53, 469, 28.1, 0, 2.03, 483, 0.08, 0.19, 0.72, 0.2, 194, 0, 0.14, 0, 1, 49]),
    F('Kale, raw', ['kale'], { raw: true, cup: 21 }, [35, 2.9, 4.4, 1.5, 4.1, 1, 0.18, 53, 348, 254, 1.6, 33, 0.39, 241, 93.4, 0, 0.66, 389.6, 0.11, 0.35, 1.18, 0.15, 62, 0, 0.18, 0, 0.9, 55]),
    F('Romaine lettuce', ['lettuce', 'romaine', 'salad greens', 'green salad'], { raw: true, cup: 47 }, [17, 1.2, 3.3, 0.3, 2.1, 1.2, 0.04, 8, 247, 33, 0.97, 14, 0.23, 436, 4, 0, 0.13, 102.5, 0.07, 0.07, 0.31, 0.07, 136, 0, 0.11, 0, 0.4, 30]),
    F('Mushrooms, cooked', ['mushrooms', 'mushroom'], { cup: 156 }, [28, 2.2, 5.3, 0.5, 2.2, 2.3, 0.06, 2, 356, 6, 1.74, 12, 0.87, 0, 4, 0.2, 0.01, 0, 0.07, 0.3, 4.46, 0.09, 18, 0.04, 0, 0, 12, 87]),
    F('Carrot', ['carrot', 'carrots'], { raw: true, unit: 61, cup: 128 }, [41, 0.9, 9.6, 0.2, 2.8, 4.7, 0.04, 69, 320, 33, 0.3, 12, 0.24, 835, 5.9, 0, 0.66, 13.2, 0.07, 0.06, 0.98, 0.14, 19, 0, 0, 0, 0.1, 35]),
    F('Tomato', ['tomato', 'tomatoes'], { raw: true, unit: 123 }, [18, 0.9, 3.9, 0.2, 1.2, 2.6, 0.03, 5, 237, 10, 0.27, 11, 0.17, 42, 13.7, 0, 0.54, 7.9, 0.04, 0.02, 0.59, 0.08, 15, 0, 0, 0, 0, 24]),
    F('Cucumber', ['cucumber', 'cucumbers'], { raw: true, unit: 300 }, [15, 0.7, 3.6, 0.1, 0.5, 1.7, 0.01, 2, 147, 16, 0.28, 13, 0.2, 5, 2.8, 0, 0.03, 16.4, 0.03, 0.03, 0.1, 0.04, 7, 0, 0.01, 0, 0.3, 24]),
    F('Onion', ['onion', 'onions'], { raw: true, unit: 110 }, [40, 1.1, 9.3, 0.1, 1.7, 4.2, 0.04, 4, 146, 23, 0.21, 10, 0.17, 0, 7.4, 0, 0.02, 0.4, 0.05, 0.03, 0.12, 0.12, 19, 0, 0, 0, 0.5, 29]),
    F('Red bell pepper', ['bell pepper', 'red pepper', 'capsicum', 'pepper'], { raw: true, unit: 119 }, [31, 1, 6, 0.3, 2.1, 4.2, 0.03, 4, 211, 7, 0.43, 12, 0.25, 157, 127.7, 0, 1.58, 4.9, 0.05, 0.09, 0.98, 0.29, 46, 0, 0.03, 0, 0.1, 26]),
    F('Avocado', ['avocado', 'avocados'], { raw: true, unit: 136 }, [160, 2, 8.5, 14.7, 6.7, 0.7, 2.1, 7, 485, 12, 0.55, 29, 0.64, 7, 10, 0, 2.07, 21, 0.07, 0.13, 1.74, 0.26, 81, 0, 0.11, 0, 0.4, 52]),
    F('Banana', ['banana', 'bananas'], { raw: true, unit: 118 }, [89, 1.1, 22.8, 0.3, 2.6, 12.2, 0.1, 1, 358, 5, 0.26, 27, 0.15, 3, 8.7, 0, 0.1, 0.5, 0.03, 0.07, 0.67, 0.37, 20, 0, 0.03, 0, 1, 22]),
    F('Apple', ['apple', 'apples'], { raw: true, unit: 182 }, [52, 0.3, 13.8, 0.2, 2.4, 10.4, 0.03, 1, 107, 6, 0.12, 5, 0.04, 3, 4.6, 0, 0.18, 2.2, 0.02, 0.03, 0.09, 0.04, 3, 0, 0.01, 0, 0, 11]),
    F('Orange', ['orange', 'oranges'], { raw: true, unit: 131 }, [47, 0.9, 11.8, 0.1, 2.4, 9.4, 0.02, 0, 181, 40, 0.1, 10, 0.07, 11, 53.2, 0, 0.18, 0, 0.09, 0.04, 0.28, 0.06, 30, 0, 0.01, 0, 0.5, 14]),
    F('Mango', ['mango', 'mangoes'], { raw: true, unit: 200, cup: 165 }, [60, 0.8, 15, 0.4, 1.6, 13.7, 0.09, 1, 168, 11, 0.16, 10, 0.09, 54, 36.4, 0, 0.9, 4.2, 0.03, 0.04, 0.67, 0.12, 43, 0, 0.05, 0, 0.6, 14]),
    F('Grapes', ['grapes'], { raw: true, cup: 151 }, [69, 0.7, 18.1, 0.2, 0.9, 15.5, 0.05, 2, 191, 10, 0.36, 7, 0.07, 3, 3.2, 0, 0.19, 14.6, 0.07, 0.07, 0.19, 0.09, 2, 0, 0.01, 0, 0.1, 20]),
    F('Blueberries', ['blueberries', 'blueberry'], { raw: true, cup: 148 }, [57, 0.7, 14.5, 0.3, 2.4, 10, 0.03, 1, 77, 6, 0.28, 6, 0.16, 3, 9.7, 0, 0.57, 19.3, 0.04, 0.04, 0.42, 0.05, 6, 0, 0.06, 0, 0.1, 12]),
    F('Strawberries', ['strawberries', 'strawberry'], { raw: true, cup: 152, unit: 12 }, [32, 0.7, 7.7, 0.3, 2, 4.9, 0.02, 1, 153, 16, 0.41, 13, 0.14, 1, 58.8, 0, 0.29, 2.2, 0.02, 0.02, 0.39, 0.05, 24, 0, 0.07, 0, 0.4, 24]),
    F('Pineapple', ['pineapple'], { raw: true, cup: 165 }, [50, 0.5, 13.1, 0.1, 1.4, 9.9, 0.01, 1, 109, 13, 0.29, 12, 0.12, 3, 47.8, 0, 0.02, 0.7, 0.08, 0.03, 0.5, 0.11, 18, 0, 0.02, 0, 0.1, 8]),
    F('Watermelon', ['watermelon'], { raw: true, cup: 152 }, [30, 0.6, 7.6, 0.2, 0.4, 6.2, 0.02, 1, 112, 7, 0.24, 10, 0.1, 28, 8.1, 0, 0.05, 0.1, 0.03, 0.02, 0.18, 0.05, 3, 0, 0, 0, 0.4, 11]),
    F('Papaya', ['papaya'], { raw: true, cup: 145 }, [43, 0.5, 10.8, 0.3, 1.7, 7.8, 0.08, 8, 182, 20, 0.25, 21, 0.08, 47, 60.9, 0, 0.3, 2.6, 0.02, 0.03, 0.36, 0.04, 37, 0, 0.03, 0, 0.6, 10]),
    F('Dates', ['dates', 'date', 'medjool dates', 'khajur'], { raw: true, unit: 24 }, [277, 1.8, 75, 0.2, 6.7, 66.5, 0, 1, 696, 64, 0.9, 54, 0.44, 7, 0, 0, 0.05, 2.7, 0.05, 0.06, 1.61, 0.25, 15, 0, 0, 0, 0, 62]),
    F('Milk, 2%', ['milk', '2% milk', 'low fat milk'], { cup: 250 }, [50, 3.3, 4.8, 2, 0, 5.1, 1.3, 47, 140, 120, 0.03, 11, 0.48, 56, 0.2, 1.1, 0.03, 0.2, 0.04, 0.17, 0.09, 0.04, 5, 0.47, 0.01, 8, 3.3, 92]),
    F('Milk, whole', ['whole milk', 'full fat milk', 'homogenized milk'], { cup: 250 }, [61, 3.2, 4.8, 3.3, 0, 5.1, 1.9, 43, 132, 113, 0.03, 10, 0.37, 46, 0, 1.1, 0.07, 0.3, 0.05, 0.17, 0.09, 0.04, 5, 0.45, 0.02, 10, 3.7, 84]),
    F('Soy milk, unsweetened', ['soy milk', 'soya milk'], { cup: 250 }, [33, 2.9, 1.7, 1.8, 0.4, 0.6, 0.2, 37, 120, 123, 0.44, 15, 0.12, 46, 0, 1.2, 0.1, 3, 0.06, 0.2, 0.15, 0.03, 10, 1.1, 0.07, 0, 4.8, 43]),
    F('Almond milk, unsweetened', ['almond milk'], { cup: 250 }, [15, 0.6, 0.3, 1.2, 0.2, 0, 0.1, 72, 67, 197, 0.3, 7, 0.06, 64, 0, 1, 6.3, 0, 0.01, 0.01, 0.1, 0, 1, 0, 0, 0, 0.1, 9]),
    F('Greek yogurt, plain, non-fat', ['greek yogurt', 'greek yoghurt'], { cup: 245 }, [59, 10.2, 3.6, 0.4, 0, 3.2, 0.1, 36, 141, 110, 0.07, 11, 0.52, 1, 0, 0, 0.01, 0, 0.02, 0.28, 0.21, 0.06, 7, 0.75, 0, 5, 9.7, 135]),
    F('Yogurt / curd, plain', ['yogurt', 'yoghurt', 'curd', 'dahi'], { cup: 245, katori: 150 }, [61, 3.5, 4.7, 3.3, 0, 4.7, 2.1, 46, 155, 121, 0.05, 12, 0.59, 27, 0.5, 0.1, 0.06, 0.2, 0.03, 0.14, 0.08, 0.03, 7, 0.37, 0.03, 13, 2.2, 95]),
    F('Cottage cheese, 2%', ['cottage cheese'], { cup: 226 }, [84, 11, 4.3, 2.3, 0, 4, 1.2, 330, 125, 111, 0.16, 11, 0.5, 30, 0, 0.1, 0.02, 0.1, 0.03, 0.2, 0.15, 0.08, 15, 0.5, 0.01, 12, 10, 150]),
    F('Cheddar cheese', ['cheese', 'cheddar'], { unit: 28 }, [403, 24.9, 1.3, 33.1, 0, 0.5, 21.1, 621, 98, 721, 0.7, 28, 3.1, 265, 0, 0.6, 0.29, 2.8, 0.03, 0.38, 0.08, 0.07, 18, 0.83, 0.37, 105, 13.9, 512]),
    F('Whey protein (typical)', ['whey', 'whey protein', 'protein powder', 'protein shake', 'protein scoop'], { est: true, scoop: 30, unit: 30 }, [400, 80, 8, 6, 0, 5, 3.5, 200, 500, 450, 1, 100, 2, 0, 0, 0, 0, 0, 0.1, 0.4, 0.3, 0.3, 10, 1, 0, 150, 10, 300]),
    F('Almonds', ['almonds', 'almond', 'badam'], { raw: true, unit: 1.2, cup: 143 }, [579, 21.2, 21.6, 49.9, 12.5, 4.4, 3.8, 1, 733, 269, 3.71, 270, 3.12, 0, 0, 0, 25.6, 0, 0.21, 1.14, 3.6, 0.14, 44, 0, 0, 0, 4.1, 481]),
    F('Walnuts', ['walnuts', 'walnut'], { raw: true, unit: 4, cup: 117 }, [654, 15.2, 13.7, 65.2, 6.7, 2.6, 6.1, 2, 441, 98, 2.91, 158, 3.09, 1, 1.3, 0, 0.7, 2.7, 0.34, 0.15, 1.13, 0.54, 98, 0, 9.08, 0, 4.9, 346]),
    F('Cashews', ['cashews', 'cashew', 'kaju'], { raw: true, unit: 1.5, cup: 137 }, [553, 18.2, 30.2, 43.9, 3.3, 5.9, 7.8, 12, 660, 37, 6.68, 292, 5.78, 0, 0.5, 0, 0.9, 34.1, 0.42, 0.06, 1.06, 0.42, 25, 0, 0.06, 0, 19.9, 593]),
    F('Peanuts', ['peanuts', 'peanut', 'groundnuts'], { raw: true, cup: 146 }, [567, 25.8, 16.1, 49.2, 8.5, 4, 6.3, 18, 705, 92, 4.58, 168, 3.27, 0, 0, 0, 8.33, 0, 0.64, 0.14, 12.07, 0.35, 240, 0, 0, 0, 7.2, 376]),
    F('Peanut butter', ['peanut butter'], { tbsp: 16 }, [588, 25.1, 20, 50.4, 6, 9.2, 10.3, 459, 649, 43, 1.74, 154, 2.51, 0, 0, 0, 9, 0.3, 0.15, 0.19, 13.4, 0.55, 87, 0, 0.08, 0, 4.1, 335]),
    F('Chia seeds', ['chia', 'chia seeds'], { raw: true, tbsp: 12 }, [486, 16.5, 42.1, 30.7, 34.4, 0, 3.3, 16, 407, 631, 7.72, 335, 4.58, 0, 1.6, 0, 0.5, 0, 0.62, 0.17, 8.83, 0, 49, 0, 17.8, 0, 55.2, 860]),
    F('Flaxseed, ground', ['flaxseed', 'flax seeds', 'flax', 'alsi'], { raw: true, tbsp: 7 }, [534, 18.3, 28.9, 42.2, 27.3, 1.6, 3.7, 30, 813, 255, 5.73, 392, 4.34, 0, 0.6, 0, 0.31, 4.3, 1.64, 0.16, 3.08, 0.47, 87, 0, 22.8, 0, 25.4, 642]),
    F('Brazil nuts', ['brazil nut', 'brazil nuts'], { raw: true, unit: 5 }, [659, 14.3, 11.7, 67.1, 7.5, 2.3, 15.1, 3, 659, 160, 2.43, 376, 4.06, 0, 0.7, 0, 5.65, 0, 0.62, 0.04, 0.3, 0.1, 22, 0, 0.02, 0, 1917, 725]),
    F('Pumpkin seeds, roasted', ['pumpkin seeds', 'roasted pumpkin seeds', 'pepitas'], { raw: true, tbsp: 8 }, [574, 29.8, 14.7, 49.1, 6.5, 1.3, 8.7, 18, 788, 52, 8.07, 550, 7.64, 1, 0.3, 0, 0.56, 4.5, 0.07, 0.15, 4.43, 0.1, 57, 0, 0.1, 0, 9.4, 1174]),
    F('Hemp hearts', ['hemp hearts', 'hemp seeds', 'hulled hemp'], { raw: true, tbsp: 10 }, [553, 31.6, 8.7, 48.8, 4, 1.5, 4.6, 5, 1200, 70, 7.95, 700, 9.9, 1, 0.5, 0, 0.8, 0, 1.28, 0.29, 9.2, 0.6, 110, 0, 8.7, 0, 0, 1650]),
    F('Halim (garden cress) seeds', ['halim', 'halim seeds', 'aliv', 'aliv seeds', 'garden cress seeds', 'garden cress'], { raw: true, est: true, tbsp: 9 }, [454, 25.3, 30, 24.5, 7.6, 1, 2.5, 20, 1236, 377, 100, 430, 5.5, 0, 0, 0, 1, 0, 0.6, 0.6, 14.3, 0.3, 100, 0, 8, 0, 20, 723]),
    F('Psyllium husk', ['psyllium', 'psyllium husk', 'isabgol', 'metamucil', 'fibre powder', 'fiber powder'], { raw: true, est: true, tbsp: 5, tsp: 1.7 }, [200, 2, 85, 0.6, 80, 0, 0, 50, 50, 140, 1.5, 20, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 30]),
    F('Cocoa powder, unsweetened', ['cocoa', 'cocoa powder', 'cacao powder'], { raw: true, tbsp: 5.4, tsp: 1.8 }, [228, 19.6, 57.9, 13.7, 37, 1.8, 8.1, 21, 1524, 128, 13.86, 499, 6.81, 0, 0, 0, 0.1, 2.5, 0.08, 0.24, 2.19, 0.12, 32, 0, 0, 0, 14.3, 734]),
    F('High-protein skim milk (ultra-filtered, 0% fat)', ['high protein milk', 'protein milk', 'zero fat high protein milk', '0% high protein milk', 'fairlife', 'ultrafiltered milk', 'skim milk', 'fat free milk', 'zero fat milk'], { est: true, cup: 250 }, [34, 5.3, 2.5, 0.1, 0, 2.5, 0.1, 50, 165, 150, 0.03, 17, 0.5, 60, 0, 1, 0, 0, 0.04, 0.18, 0.09, 0.04, 5, 0.45, 0, 2, 3, 120]),
    F('Water', ['water', 'glass of water'], { raw: true, cup: 250 }, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    F('Olive oil', ['olive oil', 'extra virgin olive oil'], { tbsp: 13.5 }, [884, 0, 0, 100, 0, 0, 13.8, 2, 1, 1, 0.56, 0, 0, 0, 0, 0, 14.4, 60.2, 0, 0, 0, 0, 0, 0, 0.76, 0, 0, 0]),

    // ---- cooking ingredients, raw / dry, for your own recipes (USDA FoodData Central and IFCT 2017 values, per 100 g)
    N_('Rice, white, raw', ['raw rice', 'dry rice', 'uncooked rice', 'raw basmati rice', 'dry basmati rice', 'raw sona masoori', 'sona masoori rice raw', 'rice raw'], { cup: 185, dry: true }, { kcal: 365, protein: 7.1, carbs: 80, fat: 0.7, fibre: 1.3, potassium: 115, calcium: 28, iron: 0.8, magnesium: 25, zinc: 1.1, b1: 0.07, b3: 1.6, phosphorus: 115, selenium: 15 }),
    N_('Brown rice, raw', ['raw brown rice', 'dry brown rice', 'uncooked brown rice'], { cup: 185, dry: true }, { kcal: 367, protein: 7.5, carbs: 76, fat: 2.7, fibre: 3.4, potassium: 268, calcium: 9, iron: 1.8, magnesium: 143, zinc: 2, b1: 0.4, b3: 5.1, b6: 0.5, phosphorus: 264, selenium: 23 }),
    N_('Toor dal, dry', ['dry toor dal', 'toor dal dry', 'raw toor dal', 'uncooked toor dal', 'dry kandi pappu', 'raw kandi pappu', 'dry dal', 'raw dal', 'dry tuvar dal', 'dry arhar dal'], { cup: 200, dry: true }, { kcal: 343, protein: 21.7, carbs: 62.8, fat: 1.5, fibre: 15, sugar: 0, sodium: 17, potassium: 1392, calcium: 130, iron: 5.2, magnesium: 183, zinc: 2.8, b1: 0.64, b3: 2.97, b6: 0.28, folate: 456, phosphorus: 367, selenium: 8 }),
    N_('Moong dal, dry', ['dry moong dal', 'moong dal dry', 'raw moong dal', 'dry pesara pappu', 'raw pesara pappu', 'dry green gram', 'raw green gram', 'dry whole moong', 'dry mung beans'], { cup: 200, dry: true }, { kcal: 347, protein: 23.9, carbs: 62.6, fat: 1.2, fibre: 16.3, sodium: 15, potassium: 1246, calcium: 132, iron: 6.7, magnesium: 189, zinc: 2.7, b1: 0.62, b6: 0.38, folate: 625, phosphorus: 367, selenium: 8 }),
    N_('Chana dal, dry', ['dry chana dal', 'chana dal dry', 'raw chana dal', 'dry senaga pappu', 'raw senaga pappu', 'dry bengal gram dal'], { cup: 200, dry: true }, { kcal: 360, protein: 20.5, carbs: 60.5, fat: 5.3, fibre: 17, sodium: 24, potassium: 800, calcium: 56, iron: 5.3, magnesium: 120, zinc: 3, folate: 400, phosphorus: 330 }),
    N_('Urad dal, dry', ['dry urad dal', 'urad dal dry', 'raw urad dal', 'dry minapa pappu', 'raw minapa pappu', 'dry black gram dal', 'dry minappappu'], { cup: 200, dry: true }, { kcal: 341, protein: 25.2, carbs: 59, fat: 1.6, fibre: 18.3, sodium: 38, potassium: 983, calcium: 138, iron: 7.6, magnesium: 267, zinc: 3.4, folate: 216, phosphorus: 379 }),
    N_('Masoor dal, dry', ['dry masoor dal', 'masoor dal dry', 'raw masoor dal', 'dry red lentils', 'raw red lentils', 'dry lentils', 'raw lentils'], { cup: 190, dry: true }, { kcal: 352, protein: 24.6, carbs: 63.4, fat: 1.1, fibre: 10.7, sodium: 6, potassium: 677, calcium: 35, iron: 6.5, magnesium: 47, zinc: 3.3, b1: 0.87, b6: 0.54, folate: 479, phosphorus: 281 }),
    N_('Chickpeas, dry', ['dry chickpeas', 'raw chickpeas', 'dry chana', 'dry kabuli chana', 'dry senagalu', 'dry kala chana'], { cup: 200, dry: true }, { kcal: 378, protein: 20.5, carbs: 63, fat: 6, fibre: 12.2, sodium: 24, potassium: 718, calcium: 57, iron: 4.3, magnesium: 79, zinc: 2.8, folate: 557, phosphorus: 252 }),
    N_('Vegetable oil', ['oil', 'cooking oil', 'vegetable oil', 'sunflower oil', 'groundnut oil', 'peanut oil', 'canola oil', 'rice bran oil', 'sesame oil', 'gingelly oil'], { tbsp: 13.6, tsp: 4.5 }, { kcal: 884, fat: 100, satfat: 11, vitE: 20, vitK: 20 }),
    N_('Coconut oil', ['coconut oil'], { tbsp: 13.6, tsp: 4.5 }, { kcal: 892, fat: 99, satfat: 82 }),
    N_('Coconut, fresh grated', ['coconut', 'grated coconut', 'fresh coconut', 'coconut grated', 'kobbari', 'thengai', 'coconut pieces'], { cup: 80, tbsp: 5 }, { kcal: 354, protein: 3.3, carbs: 15.2, fat: 33.5, fibre: 9, sugar: 6.2, satfat: 29.7, sodium: 20, potassium: 356, calcium: 14, iron: 2.4, magnesium: 32, zinc: 1.1, phosphorus: 113, selenium: 10 }),
    N_('Coconut milk', ['coconut milk', 'canned coconut milk', 'thick coconut milk'], { cup: 240, tbsp: 15 }, { kcal: 197, protein: 2, carbs: 2.8, fat: 21.3, satfat: 18.9, sodium: 13, potassium: 220, iron: 3.3, magnesium: 46 }),
    N_('Tamarind pulp', ['tamarind', 'tamarind pulp', 'imli', 'chintapandu', 'puli'], { tbsp: 15, tsp: 5 }, { kcal: 239, protein: 2.8, carbs: 62.5, fat: 0.6, fibre: 5.1, sugar: 57, sodium: 28, potassium: 628, calcium: 74, iron: 2.8, magnesium: 92, phosphorus: 113 }),
    N_('Mustard seeds', ['mustard seeds', 'mustard', 'avalu', 'rai', 'kadugu'], { tsp: 3.5, tbsp: 10 }, { kcal: 508, protein: 26.1, carbs: 28.1, fat: 36.2, fibre: 12.2, calcium: 266, iron: 9.2, magnesium: 370, zinc: 6.1, selenium: 208, phosphorus: 828 }),
    N_('Cumin seeds', ['cumin', 'cumin seeds', 'jeera', 'jeelakarra', 'jeera seeds'], { tsp: 2, tbsp: 6 }, { kcal: 375, protein: 17.8, carbs: 44.2, fat: 22.3, fibre: 10.5, calcium: 931, iron: 66.4, magnesium: 366, zinc: 4.8 }),
    N_('Curry leaves', ['curry leaves', 'curry leaf', 'karivepaku', 'kadi patta', 'kariveppilai'], { unit: 2 }, { kcal: 108, protein: 6.1, carbs: 18.7, fat: 1, fibre: 6.4, calcium: 830, iron: 0.9, vitC: 4 }),
    N_('Turmeric powder', ['turmeric', 'turmeric powder', 'haldi', 'pasupu', 'manjal'], { tsp: 3, tbsp: 9 }, { kcal: 312, protein: 9.7, carbs: 67.1, fat: 3.3, fibre: 22.7, potassium: 2080, calcium: 168, iron: 55, magnesium: 208 }),
    N_('Red chilli powder', ['chilli powder', 'red chilli powder', 'chili powder', 'karam', 'karam podi', 'mirchi powder', 'red chilli', 'red chillies', 'dry red chilli', 'dry red chillies', 'endu mirapakaya'], { tsp: 2.7, tbsp: 8, unit: 1 }, { kcal: 282, protein: 13.5, carbs: 50, fat: 14.3, fibre: 34.8, sodium: 76, potassium: 1950, iron: 17.3, vitA: 1483, vitE: 29 }),
    N_('Green chilli', ['green chilli', 'green chillies', 'green chili', 'green chilies', 'pachi mirapakaya', 'pachi mirchi', 'chilli', 'chillies', 'chili'], { unit: 5 }, { kcal: 40, protein: 2, carbs: 9.5, fat: 0.2, fibre: 1.5, potassium: 340, vitC: 242, vitA: 59 }),
    N_('Garlic', ['garlic', 'garlic clove', 'garlic cloves', 'vellulli', 'lahsun', 'poondu'], { unit: 3, tsp: 3, tbsp: 9 }, { kcal: 149, protein: 6.4, carbs: 33, fat: 0.5, fibre: 2.1, potassium: 401, calcium: 181, vitC: 31, b6: 1.2, selenium: 14 }),
    N_('Ginger', ['ginger', 'allam', 'adrak', 'inji', 'ginger garlic paste'], { unit: 5, tsp: 3, tbsp: 6 }, { kcal: 80, protein: 1.8, carbs: 17.8, fat: 0.8, fibre: 2, potassium: 415, magnesium: 43, vitC: 5 }),
    N_('Salt', ['salt', 'table salt', 'uppu'], { tsp: 6, tbsp: 18 }, { sodium: 38758 }),
    N_('Coriander leaves', ['coriander leaves', 'cilantro', 'kothimeera', 'dhaniya leaves', 'coriander'], { cup: 16, tbsp: 1 }, { kcal: 23, protein: 2.1, carbs: 3.7, fat: 0.5, fibre: 2.8, potassium: 521, calcium: 67, iron: 1.8, vitA: 337, vitC: 27, vitK: 310 }),
    N_('Coriander powder', ['coriander powder', 'dhaniya powder', 'dhania powder', 'dhaniyalu podi'], { tsp: 2, tbsp: 5 }, { kcal: 298, protein: 12.4, carbs: 55, fat: 17.8, fibre: 41.9, calcium: 709, iron: 16.3, magnesium: 330 }),
    N_('Masala powder', ['sambar powder', 'rasam powder', 'garam masala', 'curry powder', 'chicken masala', 'masala powder', 'pulusu podi', 'biryani masala', 'meat masala'], { tsp: 2.5, tbsp: 7, est: true }, { kcal: 320, protein: 12, carbs: 50, fat: 12, fibre: 25, iron: 20, calcium: 400 }),
    N_('Whole wheat flour (atta)', ['atta', 'wheat flour', 'whole wheat flour', 'godhuma pindi', 'chapati flour', 'chakki atta'], { cup: 120, tbsp: 8 }, { kcal: 340, protein: 13.2, carbs: 72, fat: 2.5, fibre: 10.7, potassium: 363, calcium: 34, iron: 3.6, magnesium: 137, zinc: 2.6, b1: 0.5, b3: 5, folate: 44, phosphorus: 357, selenium: 62 }),
    N_('Ragi flour', ['ragi flour', 'finger millet flour', 'ragi pindi', 'nachni flour', 'ragi atta'], { cup: 120, tbsp: 8 }, { kcal: 320, protein: 7.2, carbs: 66.8, fat: 1.9, fibre: 11.2, calcium: 364, iron: 4.6, magnesium: 146, zinc: 2.5, phosphorus: 210 }),
    N_('Rava (semolina)', ['rava', 'semolina', 'sooji', 'suji', 'bombay rava', 'upma rava', 'idli rava'], { cup: 170, tbsp: 10 }, { kcal: 360, protein: 12.7, carbs: 72.8, fat: 1.1, fibre: 3.9, potassium: 186, calcium: 17, iron: 1.2, magnesium: 47, zinc: 1.1, phosphorus: 136, selenium: 89 }),
    N_('Rice flour', ['rice flour', 'biyyam pindi', 'biyyapu pindi'], { cup: 158, tbsp: 10 }, { kcal: 366, protein: 6, carbs: 80, fat: 1.4, fibre: 2.4, potassium: 76, iron: 0.4, magnesium: 35 }),
    N_('Besan (gram flour)', ['besan', 'gram flour', 'chickpea flour', 'senaga pindi', 'kadalai maavu'], { cup: 92, tbsp: 7 }, { kcal: 387, protein: 22.4, carbs: 57.8, fat: 6.7, fibre: 10.8, potassium: 846, calcium: 45, iron: 4.9, magnesium: 166, zinc: 2.8, folate: 437, phosphorus: 318 }),
    N_('Jaggery', ['jaggery', 'gur', 'bellam', 'vellam'], { tbsp: 15, tsp: 5 }, { kcal: 383, protein: 0.4, carbs: 98, sugar: 85, fat: 0.1, potassium: 1050, calcium: 80, iron: 2.6, magnesium: 70 }),
    N_('Poha, raw', ['poha', 'flattened rice', 'atukulu', 'aval', 'avalakki', 'beaten rice'], { cup: 70, dry: true }, { kcal: 346, protein: 6.6, carbs: 77.3, fat: 1.2, fibre: 3.5, iron: 2.7, magnesium: 40 }),
    N_('Foxtail millet, raw', ['foxtail millet', 'korralu', 'thinai', 'navane', 'kangni', 'millet'], { cup: 200, dry: true }, { kcal: 351, protein: 12.3, carbs: 60.9, fat: 4.3, fibre: 8, calcium: 31, iron: 2.8, magnesium: 81, zinc: 2.4, phosphorus: 290 }),
    N_('Cabbage', ['cabbage', 'cabbage raw'], { cup: 89, unit: 900 }, { kcal: 25, protein: 1.3, carbs: 5.8, fat: 0.1, fibre: 2.5, sugar: 3.2, sodium: 18, potassium: 170, calcium: 40, vitC: 36.6, vitK: 76, folate: 43 }),
    N_('Green beans', ['beans', 'green beans', 'french beans', 'string beans', 'beans chikkudu'], { cup: 100 }, { kcal: 31, protein: 1.8, carbs: 7, fat: 0.2, fibre: 2.7, potassium: 211, calcium: 37, iron: 1, vitA: 35, vitC: 12.2, vitK: 43, folate: 33 }),
    N_('Brinjal', ['brinjal', 'brinjals', 'eggplant', 'vankaya', 'baingan', 'kathirikai'], { unit: 80, cup: 82 }, { kcal: 25, protein: 1, carbs: 5.9, fat: 0.2, fibre: 3, potassium: 229, magnesium: 14, vitK: 3.5, folate: 22 }),
    N_('Okra', ['okra', 'bhindi', 'bendakaya', 'ladies finger', 'lady finger', 'vendakkai'], { cup: 100, unit: 12 }, { kcal: 33, protein: 1.9, carbs: 7.5, fat: 0.2, fibre: 3.2, potassium: 299, calcium: 82, magnesium: 57, vitA: 36, vitC: 23, vitK: 31, folate: 60 }),
    N_('Bottle gourd', ['bottle gourd', 'sorakaya', 'lauki', 'sorakkai'], { cup: 116 }, { kcal: 14, protein: 0.6, carbs: 3.4, fat: 0, fibre: 0.5, potassium: 150, calcium: 26, vitC: 10 }),
    N_('Ridge gourd', ['ridge gourd', 'beerakaya', 'peerkangai', 'turai'], { cup: 100 }, { kcal: 20, protein: 1.2, carbs: 4.4, fat: 0.2, fibre: 1.1, potassium: 139, vitC: 12 }),
    N_('Ivy gourd', ['ivy gourd', 'dondakaya', 'tindora', 'kovakkai'], { cup: 100, unit: 10 }, { kcal: 18, protein: 1.2, carbs: 3.1, fat: 0.1, fibre: 1.6, calcium: 40, iron: 1.4 }),
    N_('Drumstick (moringa pods)', ['drumstick', 'drumsticks', 'munagakaya', 'moringa pods', 'murungakkai'], { unit: 40 }, { kcal: 37, protein: 2.1, carbs: 8.5, fat: 0.2, fibre: 3.2, potassium: 461, calcium: 30, magnesium: 45, vitC: 141 }),
    N_('Pumpkin', ['pumpkin', 'gummadikaya', 'yellow pumpkin', 'kaddu'], { cup: 116 }, { kcal: 26, protein: 1, carbs: 6.5, fat: 0.1, fibre: 0.5, potassium: 340, vitA: 426, vitC: 9 }),
    N_('Cauliflower', ['cauliflower', 'gobi', 'cauliflower florets'], { cup: 107, unit: 575 }, { kcal: 25, protein: 1.9, carbs: 5, fat: 0.3, fibre: 2, potassium: 299, calcium: 22, vitC: 48.2, vitK: 15.5, folate: 57 }),
    N_('Capsicum', ['capsicum', 'bell pepper', 'bell peppers', 'green pepper', 'red pepper', 'capsicums'], { unit: 120, cup: 149 }, { kcal: 24, protein: 1, carbs: 5.5, fat: 0.2, fibre: 1.8, potassium: 190, vitA: 90, vitC: 110 }),
    N_('Gongura leaves', ['gongura', 'gongura leaves', 'roselle leaves', 'pulicha keerai'], { cup: 40, est: true }, { kcal: 49, protein: 1.7, carbs: 10, fat: 1.1, fibre: 2, calcium: 172, iron: 2.3, vitC: 20 }),
    N_('Lemon juice', ['lemon juice', 'lemon', 'lime juice', 'nimmakaya', 'lemons'], { tbsp: 15, tsp: 5, unit: 30 }, { kcal: 22, protein: 0.4, carbs: 6.9, fat: 0.2, fibre: 0.3, potassium: 103, vitC: 38.7 }),
    N_('Sesame seeds', ['sesame', 'sesame seeds', 'til', 'nuvvulu', 'ellu'], { tbsp: 9, tsp: 3 }, { kcal: 573, protein: 17.7, carbs: 23.4, fat: 49.7, fibre: 11.8, satfat: 7, calcium: 975, iron: 14.6, magnesium: 351, zinc: 7.8, phosphorus: 629 }),
    N_('Potato, raw', ['raw potato', 'potato raw', 'raw potatoes', 'uncooked potato'], { unit: 170, cup: 150, raw: true }, { kcal: 77, protein: 2, carbs: 17.5, fat: 0.1, fibre: 2.2, potassium: 425, vitC: 19.7, b6: 0.3, magnesium: 23 }),
    N_('Fish, raw (rohu / tilapia)', ['raw fish', 'fish raw', 'raw rohu', 'raw tilapia', 'uncooked fish', 'raw fish pieces'], { raw: true }, { kcal: 97, protein: 17.6, fat: 2.3, sodium: 50, potassium: 300, calcium: 30, iron: 0.6, selenium: 40, b12: 1.6, phosphorus: 200, cholesterol: 50, omega3: 0.2 }),
    N_('Shrimp, raw', ['raw prawns', 'raw shrimp', 'prawns raw', 'uncooked prawns', 'raw prawn'], { raw: true }, { kcal: 85, protein: 20.1, carbs: 0, fat: 0.5, sodium: 119, potassium: 264, calcium: 64, iron: 0.5, magnesium: 35, zinc: 1.3, selenium: 38, b12: 1.1, phosphorus: 214, cholesterol: 161, omega3: 0.3 }),
    N_('Goat / mutton, raw', ['raw mutton', 'mutton raw', 'raw goat', 'uncooked mutton', 'raw goat meat'], { raw: true }, { kcal: 109, protein: 20.6, fat: 2.3, satfat: 0.7, sodium: 82, potassium: 385, calcium: 13, iron: 2.8, zinc: 4, selenium: 8.8, b12: 1.1, phosphorus: 180, cholesterol: 57 }),
    N_('Chicken thigh, raw', ['raw chicken thigh', 'chicken thigh raw', 'raw chicken thighs', 'raw chicken curry cut', 'chicken curry cut', 'raw boneless chicken'], { raw: true }, { kcal: 121, protein: 19.7, fat: 4.1, satfat: 1, sodium: 95, potassium: 230, calcium: 9, iron: 0.9, zinc: 1.8, selenium: 23, b12: 0.5, b3: 6, phosphorus: 190, cholesterol: 94 }),
    N_('Asafoetida (hing)', ['hing', 'asafoetida', 'inguva', 'perungayam'], { tsp: 1 }, {}),
    F('Ghee', ['ghee'], { tbsp: 13 }, [876, 0.3, 0, 99.5, 0, 0, 61.9, 2, 5, 4, 0, 0, 0.01, 824, 0, 0, 2.8, 8.6, 0, 0, 0, 0, 0, 0, 1.45, 256, 0, 3]),
    F('Butter', ['butter'], { tbsp: 14 }, [717, 0.9, 0.1, 81.1, 0, 0.1, 51.4, 643, 24, 24, 0.02, 2, 0.09, 684, 0, 0, 2.32, 7, 0.01, 0.03, 0.04, 0, 3, 0.17, 0.3, 215, 1, 24]),
    F('Dark chocolate (70–85%)', ['dark chocolate', 'chocolate'], { unit: 10 }, [598, 7.8, 45.9, 42.6, 10.9, 24, 24.5, 20, 715, 73, 11.9, 228, 3.31, 2, 0, 0, 0.59, 7.3, 0.03, 0.08, 1.05, 0.04, 0, 0.28, 0.04, 3, 6.8, 308]),
    F('Sugar', ['sugar'], { tsp: 4.2, tbsp: 12.5 }, [387, 0, 100, 0, 0, 100, 0, 1, 2, 1, 0.05, 0, 0.01, 0, 0, 0, 0, 0, 0, 0.02, 0, 0, 0, 0, 0, 0, 0.6, 0]),
    F('Honey', ['honey'], { tbsp: 21 }, [304, 0.3, 82.4, 0, 0.2, 82.1, 0, 4, 52, 6, 0.42, 2, 0.22, 0, 0.5, 0, 0, 0, 0, 0.04, 0.12, 0.02, 2, 0, 0, 0, 0.8, 4]),
    F('Orange juice', ['orange juice', 'juice'], { cup: 250 }, [45, 0.7, 10.4, 0.2, 0.2, 8.4, 0.02, 1, 200, 11, 0.2, 11, 0.05, 10, 50, 0, 0.04, 0.1, 0.09, 0.03, 0.4, 0.04, 30, 0, 0.01, 0, 0.1, 17]),
    F('Coffee, black', ['coffee', 'black coffee', 'americano', 'espresso'], { cup: 240 }, [1, 0.1, 0, 0, 0, 0, 0, 2, 49, 2, 0.01, 3, 0.02, 0, 0, 0, 0.01, 0.1, 0.01, 0.08, 0.19, 0, 2, 0, 0, 0, 0, 3]),
  ];

  // Restaurant items, per item as served. Tim Hortons Canada, Nutrition Information (July 2026): medium Original Blend
  // 4 kcal; medium Regular (1 cream, 1 sugar) 100 kcal, 1 g protein, 11 g carbs, 6 g fat; plain croissant 260 kcal,
  // 6 g protein; hash brown 120 kcal, 1 g protein. The Farmer's on a plain croissant is not a listed item: it is
  // built from those parts plus the guide's egg and cheese (Egg & Cheese English Muffin less the muffin) — an estimate.
  const U = (name, aliases, o, n) => ({ name, aliases, perUnit: true, ...o, n });
  const RESTAURANT = [
    U('Tim Hortons Egg Farmer\u2019s on a plain croissant', ['egg farmers on a plain croissant', 'egg farmers on plain croissant', 'egg farmers on a croissant', 'egg farmers on croissant', 'egg farmers croissant',
      'farmers on a plain croissant', 'farmers on plain croissant', 'farmers on a croissant', 'farmers croissant', 'egg farmers breakfast', 'egg farmers', 'egg farmers sandwich', 'farmers breakfast sandwich', 'farmers breakfast',
      'tim hortons breakfast', 'tims breakfast', 'tim hortons farmers', 'tims farmers'], { est: true, unit: 180 },
      { kcal: 510, protein: 16, carbs: 46, fat: 30, fibre: 2, sugar: 4, satfat: 12.5, sodium: 810, cholesterol: 200, calcium: 150, iron: 2.5, vitA: 120, b12: 0.5, vitD: 1, selenium: 20, folate: 60 }),
    U('Tim Hortons plain croissant', ['tim hortons croissant', 'tims croissant', 'plain croissant', 'croissant'], { unit: 60 },
      { kcal: 260, protein: 6, carbs: 30, fat: 13, satfat: 7, fibre: 1, sugar: 3, sodium: 240, cholesterol: 15 }),
    U('Tim Hortons hash brown', ['hash brown', 'hashbrown', 'hash browns', 'hashbrowns'], { unit: 55 },
      { kcal: 120, protein: 1, carbs: 15, fat: 6, satfat: 0.5, fibre: 1, sugar: 1, sodium: 220 }),
    U('Tim Hortons medium Regular coffee (1 cream, 1 sugar)', ['medium regular coffee', 'regular coffee', 'medium regular', 'tims regular', 'tim hortons regular', 'tim hortons coffee', 'tims coffee', 'one cream one sugar', '1 cream 1 sugar'], { unit: 425 },
      { kcal: 100, protein: 1, carbs: 11, fat: 6, sugar: 9, satfat: 3.5, sodium: 20, potassium: 240, calcium: 30, magnesium: 13, b2: 0.3, b3: 0.8, cholesterol: 20 }),
    U('Tim Hortons medium black coffee', ['medium black coffee', 'tims black coffee', 'tim hortons black coffee', 'medium original blend', 'original blend coffee', 'medium dark roast', 'dark roast coffee'], { unit: 425 },
      { kcal: 4, protein: 0.3, sodium: 10, potassium: 210, magnesium: 13, b2: 0.3, b3: 0.8 }),
    U('Black tea', ['black tea', 'plain tea', 'tea without milk', 'kali chai', 'english breakfast tea', 'orange pekoe', 'tea bag'], { unit: 240, src: 'db' }, { kcal: 2, protein: 0, carbs: 0.7, potassium: 88, magnesium: 7, sodium: 7 }),
    U('Green tea', ['green tea', 'green teas', 'matcha tea', 'jasmine green tea'], { unit: 240, src: 'db' }, { kcal: 2, protein: 0.5, carbs: 0, potassium: 20, magnesium: 2, sodium: 2 }),
    // Oysters: USDA FoodData Central, eastern oysters, farmed, raw (per 100 g: 59 kcal, 5.2 g protein, 5.5 g carbs, 1.6 g fat, zinc 38 mg, B12 16 mcg); one medium oyster ≈ 15 g of meat.
    U('Oysters, raw', ['oyster', 'oysters', 'raw oyster', 'raw oysters', 'oysters on the half shell', 'fresh oysters'], { unit: 15, serving: '1 medium oyster (15 g)', src: 'db' },
      { kcal: 8.9, protein: 0.78, carbs: 0.83, fat: 0.24, sodium: 27, potassium: 23, calcium: 6.6, iron: 0.75, magnesium: 3.3, zinc: 5.7, selenium: 9.6, b12: 2.4, phosphorus: 14, cholesterol: 3.8, omega3: 0.07, vitC: 0, b3: 0.2}),
    U('Oysters, cooked', ['cooked oysters', 'steamed oysters', 'grilled oysters', 'baked oysters', 'cooked oyster'], { unit: 10, serving: '1 medium cooked oyster (10 g)', src: 'db' },
      { kcal: 7.9, protein: 0.7, carbs: 0.73, fat: 0.21, sodium: 24, potassium: 21, calcium: 5.9, iron: 0.67, magnesium: 2.9, zinc: 5.1, selenium: 8.5, b12: 2.1, phosphorus: 12, cholesterol: 3.4, omega3: 0.06 }),
    // Plain fat-free kefir, typical Canadian 0% label per 250 ml (1 cup).
    U('Kefir 0% (plain)', ['kefir', 'kefir 0', 'kefir 0%', '0% kefir', '0 kefir', 'fat free kefir', 'nonfat kefir', 'non fat kefir', 'skim kefir', 'plain kefir', 'kefir milk'], { unit: 250, serving: '1 cup (250 ml)', src: 'db' },
      { kcal: 100, protein: 10, carbs: 13, sugar: 12, fat: 0.3, satfat: 0.2, sodium: 130, potassium: 420, calcium: 330, vitD: 2.5, b12: 1.1, b2: 0.4, phosphorus: 260, cholesterol: 5 }),
    // A regular chocolate chip cookie (about 30 g), typical packaged / bakery values.
    U('Chocolate chip cookie', ['chocolate cookie', 'chocolate cookies', 'chocolate chip cookie', 'chocolate chip cookies', 'choc chip cookie', 'chocolate chunk cookie', 'cookie', 'cookies'], { unit: 30, serving: '1 cookie (30 g)', src: 'db' },
      { kcal: 140, protein: 1.6, carbs: 19, sugar: 10, fibre: 0.7, fat: 7, satfat: 3.5, sodium: 100, potassium: 50, calcium: 8, iron: 0.8, cholesterol: 8 }),
    U('ISO-XP whey isolate (Applied Nutrition)', ['iso xp', 'iso-xp', 'isoxp', 'iso xp whey', 'iso-xp whey', 'whey isolate', 'new zealand whey', 'nz whey', 'iso xp new zealand whey'], { unit: 25 },
      { kcal: 92, protein: 22.5, carbs: 0.6, fat: 0.2, sugar: 0.4 }),
    U('Tim Hortons medium double-double', ['double double', 'medium double double', 'double-double', 'two cream two sugar', '2 cream 2 sugar'], { unit: 425 },
      { kcal: 194, protein: 2, carbs: 22, fat: 12, sugar: 18, satfat: 7, sodium: 30, potassium: 270, calcium: 60, cholesterol: 40 }),
  ];

  // Indian dishes, per serving as listed. Sources: Y = IFCT 2017-based chart (yourtrainer.in), N = Indian Nutrient
  // Databank (via nnwa.in), W = IFCT-based recipe chart (writeonslate.com), R = indianrecipeinfo.com, E = estimated from
  // similar dishes. Home recipes vary; carbs and fat for W and E rows are estimated to match the calories.
  const D = (name, aliases, serving, g, kcal, protein, carbs, fat, src) => ({ name, aliases, perUnit: true, est: true, dish: true, serving, unit: g, src, n: { kcal, protein, carbs, fat } });
  const DISHES = [
    D("Roti / chapati", ["roti", "rotis", "chapati", "chapatis", "chapathi", "rotli", "atta roti"], "1 medium (40 g)", 40, 120, 3.5, 22, 2, 'Y'),
    D("Phulka", ["phulka", "phulkas"], "1 phulka", 30, 75, 2.8, 15.5, 0.5, 'R'),
    D("Jowar roti", ["jowar roti", "jowar bhakri"], "1 medium", 40, 118, 3, 24, 1, 'Y'),
    D("Ragi roti", ["ragi roti", "nachni roti"], "1 medium", 40, 95, 3, 19, 1, 'Y'),
    D("Steamed rice", ["rice", "white rice", "steamed rice", "plain rice", "chawal", "basmati rice", "basmati", "annam", "sadam"], "1 katori cooked (150 g)", 150, 195, 4, 43, 0.3, 'Y'),
    D("Chicken biryani", ["chicken biryani", "biryani", "hyderabadi biryani", "dum biryani"], "1 plate (250 g)", 250, 521, 25, 61, 19, 'Y'),
    D("Curd rice", ["curd rice", "thayir sadam", "dahi chawal"], "1 katori", 150, 205, 6, 32, 6, 'Y'),
    D("Lemon rice", ["lemon rice", "chitranna"], "1 katori", 150, 245, 4, 40, 8, 'Y'),
    D("Bisi bele bath", ["bisi bele bath", "bisibelebath"], "1 cup", 200, 200, 6, 40, 2, 'E'),
    D("Pongal", ["pongal", "ven pongal"], "1 bowl", 200, 220, 6, 34, 7, 'E'),
    D("Dal / pappu", ["dal", "daal", "dhal", "pappu", "mudda pappu", "kandi pappu", "toor dal", "tuvar dal", "yellow dal", "dal tadka"], "1 katori (150 g)", 150, 140, 8, 20, 3, 'Y'),
    D("Sambar", ["sambar", "sambhar"], "1 katori", 150, 105, 5, 15, 3, 'Y'),
    D("Rasam", ["rasam"], "1 katori", 150, 50, 1.8, 7.5, 1.3, 'W'),
    D("Chicken curry", ["kodi kura", "chicken kura", "andhra chicken curry", "kozhi curry", "chicken curry", "homestyle chicken curry", "chicken gravy"], "1 katori (~200 g)", 200, 320, 29, 8, 19, 'N'),
    D("Fish curry", ["chepala pulusu", "fish pulusu", "meen curry", "meen kuzhambu", "chepala kura", "fish curry", "meen curry"], "1 bowl", 250, 282, 22.3, 8, 18, 'N'),
    D("Fish fry", ["fish fry", "tawa fish"], "1 piece (100 g)", 100, 220, 20, 6, 13, 'E'),
    D("Prawn curry", ["royyala kura", "chemmeen curry", "prawn curry", "shrimp curry", "jhinga curry"], "1 bowl", 250, 313, 24.4, 9, 20, 'N'),
    D("Egg curry", ["kodiguddu kura", "egg pulusu", "mutta curry", "egg curry", "anda curry"], "2 eggs in gravy", 250, 280, 14, 10, 21, 'Y'),
    D("Egg podimas / bhurji", ["egg bhurji", "egg podimas", "egg podi", "guddu porutu", "kodiguddu porutu", "scrambled eggs indian"], "1 bowl", 150, 130, 7.7, 3, 9.5, 'N'),
    D("Masala omelette", ["omelette", "omelettes", "omelet", "masala omelette", "egg omelette"], "1 egg omelette", 60, 144, 6.8, 2, 11, 'N'),
    D("Idli", ["idli", "idlis", "idly"], "1 medium (50 g)", 50, 60, 2, 12.5, 0.3, 'R'),
    D("Idli with sambar", ["idli sambar", "idli with sambar"], "2 idli + 1 katori sambar", 250, 221, 8.5, 39, 3, 'Y'),
    D("Plain dosa", ["dosa", "dosas", "plain dosa"], "1 medium", 80, 140, 3.5, 24, 3.5, 'R'),
    D("Masala dosa", ["masala dosa"], "1 medium", 170, 320, 7, 46, 12, 'R'),
    D("Uttapam", ["uttapam", "uthappam"], "1 uttapam", 120, 195, 4.5, 30, 6, 'E'),
    D("Medu vada", ["medu vada", "vada", "vadai"], "1 vada", 40, 100, 3, 12, 5, 'E'),
    D("Appam", ["appam", "appams"], "1 appam", 60, 120, 3, 22, 2, 'E'),
    D("Puttu", ["puttu"], "1 puttu", 150, 344, 5.3, 70, 4, 'N'),
    D("Pesarattu", ["pesarattu"], "1 pesarattu", 60, 76, 3.3, 11, 2, 'N'),
    D("Upma", ["upma", "rava upma"], "1 katori", 150, 250, 5.5, 38, 8, 'Y'),
    D("Oats porridge in milk", ["oats porridge", "oats in milk", "milk oats"], "1 katori", 200, 210, 9, 28, 7, 'Y'),
    D("Mysore pak", ["mysore pak"], "1 piece", 40, 220, 2, 20, 15, 'E'),
    D("Tea with milk", ["chai", "milk tea", "tea with milk", "masala chai", "tea"], "1 cup (150 ml)", 150, 90, 2.5, 12, 3, 'Y'),
    D("Filter coffee", ["filter coffee", "south indian coffee"], "1 tumbler", 150, 105, 3, 13, 4.5, 'W'),
    D("Buttermilk (majjiga)", ["buttermilk", "majjiga", "neer mor", "mor", "chaas", "spiced buttermilk"], "1 glass", 250, 30, 2, 3, 1, 'W'),
    D("Coconut chutney", ["chutney", "coconut chutney", "chutneys"], "2 tbsp (30 g)", 30, 70, 1, 3, 6, 'E'),
    D("Rava idli", ["rava idli", "rava idlis", "sooji idli"], "1 piece (90 g)", 90, 140, 3.2, 28, 1.8, 'S'),
    D("Oats idli", ["oats idli", "oats idlis"], "1 piece (50 g)", 50, 70, 3, 11, 1.5, 'E'),
    D("Ragi idli", ["ragi idli", "ragi idlis"], "1 piece (50 g)", 50, 70, 2.5, 14, 0.5, 'E'),
    D("Ragi dosa", ["ragi dosa", "ragi dosas", "nachni dosa"], "1 dosa (60 g)", 60, 90, 2.5, 16, 2, 'E'),
    D("Upma pesarattu", ["upma pesarattu", "pesarattu upma", "mla pesarattu"], "1 pesarattu with upma", 230, 330, 12, 50, 9, 'E'),
    D("Adai", ["adai", "adais", "adai dosa", "multi lentil dosa"], "1 adai (80 g)", 80, 150, 7, 22, 4, 'E'),
    D("Neer dosa", ["neer dosa", "neer dosas"], "1 dosa (50 g)", 50, 70, 1.3, 15, 0.5, 'E'),
    D("Set dosa", ["set dosa", "set dosas", "sponge dosa"], "1 piece (60 g)", 60, 110, 2.5, 20, 2, 'E'),
    D("Wheat dosa", ["wheat dosa", "godhuma dosa", "atta dosa"], "1 dosa (60 g)", 60, 110, 3.5, 20, 2, 'E'),
    D("Kuzhi paniyaram", ["paniyaram", "paniyarams", "kuzhi paniyaram", "guntha ponganalu", "ponganalu", "gunta ponganalu"], "3 pieces (75 g)", 75, 120, 3, 20, 3, 'E'),
    D("Idiyappam", ["idiyappam", "string hoppers", "nool puttu", "sevai"], "3 nests (150 g)", 150, 200, 5, 40, 2, 'S'),
    D("Millet upma", ["millet upma", "foxtail millet upma", "korra upma", "thinai upma", "siridhanya upma"], "1 plate (200 g)", 200, 220, 6, 34, 6, 'E'),
    D("Millet pongal", ["millet pongal", "foxtail millet pongal", "thinai pongal", "korra pongal"], "1 plate (200 g)", 200, 230, 7, 35, 7, 'E'),
    D("Ragi mudde", ["ragi mudde", "ragi sangati", "ragi ball", "ragi kali", "ragi sankati"], "1 ball (150 g)", 150, 200, 4.5, 44, 1, 'E'),
    D("Ragi java", ["ragi java", "ragi ambali", "ragi malt", "ambali", "ragi koozh"], "1 glass (250 ml)", 250, 100, 3, 18, 1.5, 'E'),
    D("Tomato chutney", ["tomato chutney", "tomato pachadi", "thakkali chutney"], "2 tbsp (30 g)", 30, 45, 0.8, 4.2, 3.1, 'S'),
    D("Peanut chutney", ["peanut chutney", "palli chutney", "groundnut chutney", "verusenaga chutney"], "2 tbsp (30 g)", 30, 90, 3.5, 4, 7, 'E'),
    D("Ginger chutney", ["ginger chutney", "allam pachadi", "allam chutney", "inji chutney"], "1 tbsp (20 g)", 20, 40, 0.5, 5, 2, 'E'),
    D("Gongura pachadi", ["gongura pachadi", "gongura chutney", "gongura pickle"], "1 tbsp (20 g)", 20, 35, 0.5, 2, 3, 'E'),
    D("Mint chutney", ["pudina chutney", "mint chutney"], "2 tbsp (30 g)", 30, 30, 1, 3, 1.5, 'E'),
    D("Kandi podi", ["kandi podi", "gunpowder", "podi", "idli podi", "karam podi"], "1 tbsp (10 g)", 10, 40, 2, 5, 1.5, 'E'),
    D("Brown rice", ["brown rice", "cooked brown rice"], "1 katori (150 g)", 150, 165, 3.8, 34, 1.3, 'E'),
    D("Millet rice", ["millet rice", "foxtail millet rice", "korra annam", "cooked millet", "siridhanya rice"], "1 katori (150 g)", 150, 170, 4.5, 33, 1.5, 'E'),
    D("Sambar rice", ["sambar rice", "sambar sadam", "sambar annam"], "1 plate (250 g)", 250, 300, 8, 52, 6, 'E'),
    D("Rasam rice", ["rasam rice", "rasam sadam", "charu annam"], "1 plate (250 g)", 250, 240, 5, 48, 2.5, 'E'),
    D("Tamarind rice", ["tamarind rice", "pulihora", "puliyogare", "puliyodharai", "puli sadam"], "1 plate (200 g)", 200, 330, 5, 55, 10, 'E'),
    D("Tomato rice", ["tomato rice", "thakkali sadam", "tomato bath"], "1 cup (203 g)", 203, 216, 4.7, 34.4, 6.6, 'C'),
    D("Coconut rice", ["coconut rice", "thengai sadam", "kobbari annam"], "1 plate (200 g)", 200, 340, 5, 48, 14, 'E'),
    D("Tomato pappu", ["tomato pappu", "tomato dal", "tomato pappu andhra"], "1 katori (150 g)", 150, 130, 7, 20, 2.5, 'R'),
    D("Palakura pappu", ["palakura pappu", "spinach dal", "keerai kootu", "dal palak andhra", "palak pappu"], "1 katori (150 g)", 150, 165, 9.3, 20.5, 5.9, 'R'),
    D("Dosakaya pappu", ["dosakaya pappu", "yellow cucumber dal"], "1 katori (150 g)", 150, 140, 7, 19, 4, 'E'),
    D("Pesara pappu", ["pesara pappu", "moong dal", "pesarapappu", "moong dal curry", "pesara pappu kura"], "1 small cup (106 g)", 106, 168, 8.9, 20, 5.8, 'C'),
    D("Pappu charu", ["pappu charu", "dal charu", "pappu chaaru"], "1 bowl (200 g)", 200, 185, 5.6, 26.3, 7.8, 'R'),
    D("Majjiga pulusu", ["majjiga pulusu", "mor kuzhambu", "mor kulambu", "moru curry", "pulissery"], "1 katori", 150, 153, 3.8, 5.3, 11.2, 'T'),
    D("Kootu", ["kootu", "kuttu", "vegetable kootu", "chana dal kootu"], "1 katori (150 g)", 150, 120, 5.5, 15, 4, 'E'),
    D("Sundal", ["sundal", "chana sundal", "chickpea sundal", "guggillu"], "1 katori (100 g)", 100, 150, 7, 20, 4.5, 'E'),
    D("Kosambari", ["kosambari", "moong dal salad", "kosumalli"], "1 katori (100 g)", 100, 90, 5, 12, 2.5, 'E'),
    D("Avial", ["avial", "aviyal"], "1 katori (about 100 g)", 100, 71, 2, 5.1, 4.4, 'T'),
    D("Poriyal / thoran", ["poriyal", "thoran", "palya", "cabbage poriyal", "beans poriyal", "carrot poriyal", "cabbage thoran", "beans thoran", "kura poriyal", "cabbage kura", "beans kura"], "1 katori (100 g)", 100, 100, 2.5, 9, 6, 'E'),
    D("Mixed vegetable curry", ["mixed veg", "mix veg", "vegetable curry", "veg curry", "kura", "koora", "kurma", "veg kurma", "vegetable kurma", "sabzi"], "1 katori (150 g)", 150, 125, 3, 14, 6, 'Y'),
    D("Bendakaya vepudu", ["bendakaya vepudu", "okra fry", "bhindi fry", "vendakkai poriyal", "bendakaya fry"], "1 katori (100 g)", 100, 130, 2.5, 9, 9, 'E'),
    D("Vankaya kura", ["vankaya kura", "brinjal curry", "eggplant curry", "vankaya curry", "kathirikai curry"], "1 katori (150 g)", 150, 120, 2.5, 11, 7.5, 'E'),
    D("Dondakaya vepudu", ["dondakaya vepudu", "ivy gourd fry", "tindora fry", "kovakkai poriyal", "dondakaya fry"], "1 katori (100 g)", 100, 110, 2, 8, 8, 'E'),
    D("Sorakaya kura", ["sorakaya kura", "bottle gourd curry", "lauki curry", "sorakaya curry"], "1 katori (150 g)", 150, 80, 2, 8, 4.5, 'E'),
    D("Beerakaya kura", ["beerakaya kura", "ridge gourd curry", "beerakaya curry", "peerkangai kootu"], "1 katori (150 g)", 150, 80, 2, 8, 4.5, 'E'),
    D("Spinach poriyal", ["keerai poriyal", "spinach poriyal", "palakura vepudu", "spinach fry", "keerai masiyal"], "1 katori (100 g)", 100, 70, 3, 5, 4.5, 'E'),
    D("Kerala vegetable stew", ["vegetable stew", "kerala stew", "veg stew", "ishtu"], "1 katori (150 g)", 150, 150, 3, 12, 10, 'E'),
    D("Olan", ["olan"], "1 katori (150 g)", 150, 100, 2.5, 8, 6.5, 'E'),
    D("Chicken pepper fry", ["chicken pepper fry", "pepper chicken", "chettinad chicken", "chicken chettinad", "kodi vepudu", "chicken fry"], "1 serving (150 g)", 150, 290, 30, 6, 16, 'E'),
    D("Gongura chicken", ["gongura chicken", "gongura kodi kura"], "1 katori (150 g)", 150, 260, 25, 7, 15, 'E'),
    D("Mutton curry", ["mutton curry", "mamsam kura", "goat curry", "mutton kura", "lamb curry"], "1 katori (150 g)", 150, 280, 22, 6, 19, 'E'),
    D("Prawn fry", ["prawn fry", "royyala vepudu", "shrimp fry", "prawns fry"], "1 serving (100 g)", 100, 180, 20, 4, 9, 'E'),
    D("Egg roast", ["egg roast", "mutta roast", "kerala egg roast", "egg masala"], "2 eggs with masala (200 g)", 200, 260, 14, 9, 19, 'E'),
    D("Tender coconut water", ["coconut water", "tender coconut", "elaneer", "kobbari neellu", "tender coconut water"], "1 glass (240 ml)", 240, 45, 1.7, 9, 0.5, 'E'),
    D("Semiya payasam", ["payasam", "semiya payasam", "paal payasam", "kheer", "vermicelli payasam"], "1 cup", 200, 200, 5, 30, 7, 'O'),
    D("Ragi ladoo", ["ragi ladoo", "ragi laddu", "ragi unde"], "1 piece (40 g)", 40, 150, 3, 20, 6, 'E'),
    D("Pappadam", ["pappad", "pappadam", "appalam", "papad", "pappads"], "1 pappad", 12, 60, 2.5, 6, 3, 'O'),
  ];

  // Supplements MAYA starts with (edit them to match your labels). Amounts are per tablet / capsule.
  const SUPPLEMENTS = [
    { name: 'Vitamin B12', aliases: ['b12', 'vitamin b12', 'b12 tablet', 'b 12'], n: { b12: 1000 } },
    { name: 'Omega-3 (fish oil)', aliases: ['omega 3', 'omega-3', 'omega3', 'fish oil'], n: { omega3: 0.6, fat: 1, kcal: 10 } },
    { name: 'Vitamin D3 (1000 IU)', aliases: ['vitamin d', 'vitamin d3', 'd3', 'vit d'], n: { vitD: 25 } },
    { name: 'Magnesium', aliases: ['magnesium'], n: { magnesium: 250 } },
    { name: 'Calcium', aliases: ['calcium'], n: { calcium: 500 } },
    { name: 'Zinc', aliases: ['zinc'], n: { zinc: 15 } },
    { name: 'Vitamin C', aliases: ['vitamin c', 'vit c'], n: { vitC: 500 } },
    { name: 'Multivitamin', aliases: ['multivitamin', 'multi vitamin', 'multi'], n: { vitA: 700, vitC: 90, vitD: 25, vitE: 15, vitK: 60, b1: 1.2, b2: 1.3, b3: 16, b6: 1.7, folate: 400, b12: 6, calcium: 200, iron: 8, magnesium: 50, zinc: 11, selenium: 55 } },
  ];

  // Quick-add tags: tapping one adds the words to the meal box, amount included, so they can be changed.
  const TAGS = [['quinoa', '150 g quinoa'], ['chicken', '200 g chicken'], ['chicken curry', '1 katori chicken curry'], ['veg curry', '1 katori vegetable curry'], ['dal', '1 katori dal'],
    ['rice', '1 katori rice'], ['roti', '2 rotis'], ['broccoli', '100 g broccoli'], ['oatmeal', '1 cup oatmeal'], ['overnight oats', 'overnight oats'], ['omelette', '2 egg omelette'],
    ['eggs', '2 boiled eggs'], ['paneer', '100 g paneer'], ['greek yogurt', '150 g greek yogurt'], ['salad', '1 cup green salad'], ['psyllium', 'half tbsp psyllium husk'],
    ['B12', 'one B12 tablet'], ['omega 3', 'one omega 3 tablet'], ['whey', '1 scoop iso xp'], ['black tea', '1 cup black tea'], ['green tea', '1 cup green tea'], ['black coffee', 'a medium black coffee'], ['dal and roti', '1 katori dal and 2 rotis'], ['idli', '3 idlis'], ['sambar', '1 katori sambar'], ['pesarattu', '2 pesarattu'], ['ragi', '1 ragi mudde'], ['curd rice', '1 katori curd rice'], ['poriyal', '1 katori poriyal'], ['rasam', '1 bowl rasam'], ['buttermilk', '1 glass buttermilk'], ['coconut water', '1 glass coconut water'], ['oysters', '6 oysters'], ['kefir 0%', '1 cup kefir 0%'], ['chocolate cookie', '1 chocolate cookie']];
  // Your overnight oats, in grams, as you make it (tbsp = tablespoon). Water adds nothing.
  const OATS_RECIPE = '1 scoop iso xp whey, 80 g oats, 2 tbsp greek yogurt, 1 tbsp chia seeds, 10 g walnuts, 6 g almonds, 250 ml high protein milk, 1 g cocoa powder, 70 g mango, 50 g blueberries, half tbsp psyllium husk, 1 brazil nut, 2 tbsp pumpkin seeds, 1 tbsp halim seeds, 1 tbsp flaxseed, 1 tbsp hemp hearts, 1 cup water';

  const WORDNUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5, quarter: 0.25, couple: 2, few: 3, dozen: 12 };
  const MASS = { g: 1, gm: 1, gms: 1, gram: 1, grams: 1, gr: 1, kg: 1000, kgs: 1000, kilo: 1000, kilos: 1000, kilogram: 1000, kilograms: 1000, mg: 0.001, oz: 28.35, ounce: 28.35, ounces: 28.35, lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
    ml: 1, millilitre: 1, milliliter: 1, millilitres: 1, milliliters: 1, l: 1000, litre: 1000, liter: 1000, litres: 1000, liters: 1000 };
  const MEASURE = { cup: 'cup', cups: 'cup', glass: 'cup', glasses: 'cup', mug: 'cup', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', spoon: 'tbsp', spoons: 'tbsp', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
    katori: 'katori', katoris: 'katori', bowl: 'bowl', bowls: 'bowl', plate: 'plate', plates: 'plate', scoop: 'scoop', scoops: 'scoop',
    piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece', slice: 'piece', slices: 'piece', handful: 'handful', handfuls: 'handful', serving: 'serving', servings: 'serving', can: 'piece', tin: 'piece',
    tablet: 'pill', tablets: 'pill', capsule: 'pill', capsules: 'pill', softgel: 'pill', softgels: 'pill', pill: 'pill', pills: 'pill', gummy: 'pill', gummies: 'pill', drop: 'pill', drops: 'pill',
    small: 'small', medium: 'medium', large: 'large', big: 'large' };

  const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
  const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9.%\- ]+/g, ' ').replace(/\s+/g, ' ').trim();

  /** The food list to match against: your own foods and supplements first, then the built-in foods. */
  function catalog(custom = []) {
    const out = [];
    for (const c of custom) {
      const q = c.source === 'label' || c.source === 'scan' ? 'label' : c.source === 'recipe' ? 'recipe' : 'own';
      out.push({ name: c.name, aliases: [norm(c.name), ...(c.aliases || []).map(norm)].filter(Boolean), kind: c.kind || 'food', per: c.per || (c.kind === 'supplement' ? 'unit' : '100g'), unit: c.unitG || null,
        serving: c.serving || null, cup: c.cupG || undefined, n: c.nutrients || c.n || {}, own: true, id: c.id, q });
    }
    for (const f of RESTAURANT) out.push({ name: f.name, aliases: f.aliases.map(norm), kind: 'food', per: 'unit', unit: f.unit || null, est: !!f.est, restaurant: f.src !== 'db', serving: f.serving, n: f.n,
      q: f.est ? 'estimate' : f.src === 'db' ? 'database' : 'label' });
    for (const f of DISHES) out.push({ name: f.name, aliases: f.aliases.map(norm), kind: 'food', per: 'unit', unit: f.unit || null, est: true, dish: true, serving: f.serving, n: f.n, q: f.src === 'E' ? 'estimate' : 'chart' });
    for (const f of FOODS) {
      const n = {}; KEYS.forEach((k, i) => { if (f.v[i]) n[k] = f.v[i]; });
      out.push({ name: f.name, aliases: f.aliases.map(norm), kind: 'food', per: '100g', unit: f.unit || null, cup: f.cup, tbsp: f.tbsp, tsp: f.tsp, katori: f.katori, plate: f.plate, scoop: f.scoop, raw: !!f.raw, dry: !!f.dry, est: !!f.est, n, q: f.est ? 'estimate' : 'database' });
    }
    return out;
  }

  /** Finds the food a phrase names: the longest alias found in it, your own first when equally long. */
  function findFood(phrase, cat, preferRaw = false) {
    let best = null;
    for (const f of cat) for (const a of f.aliases) {
      if (!a) continue;
      const re = new RegExp(`(^|\\s)${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?(\\s|$)`);
      if (re.test(phrase) && (!best || a.length > best.alias.length || (a.length === best.alias.length && f.own && !best.f.own))) best = { f, alias: a };
    }
    if (!best) return null;
    // "raw spinach" when the plain word matched the cooked food: prefer a raw or dry version if there is one
    const cookedWord = /\b(cooked|boiled|steamed)\b/.test(phrase); const rawWord = /\b(raw|uncooked|dry)\b/.test(phrase) || (preferRaw && !cookedWord); // in a recipe, ingredients are raw or dry unless you say cooked
    if (rawWord && !best.f.raw && !best.f.dry && !best.f.own && !/\b(raw|dry|uncooked)\b/.test(best.alias)) {
      const alt = cat.find((f) => !f.own && f !== best.f && f.aliases.some((a) => /\b(raw|dry|uncooked)\b/.test(a) && a.includes(best.alias)));
      if (alt) return { f: alt, alias: best.alias };
    }
    if (cookedWord && best.f.dry && !best.f.own) {
      const alt = cat.find((f) => !f.own && f !== best.f && f.aliases.some((a) => /\b(cooked)\b/.test(a) && a.includes(best.alias.split(' ').pop())));
      if (alt) return { f: alt, alias: best.alias };
    }
    return best;
  }

  /** Splits a sentence into foods: "100 g quinoa with 200 g chicken and one B12 tablet". */
  function splitParts(text) {
    return String(text || '').toLowerCase().replace(/(\d+)\s*-\s*(\d+)/g, '$2')
      .split(/\s*(?:[,;+&\n]|\bwith\b|\band\b|\bplus\b|\balso\b|\bthen\b|\bfollowed by\b)\s*/).map(norm).filter(Boolean);
  }

  function readPart(part, cat, preferRaw = false) {
    const hit = findFood(part, cat, preferRaw);
    if (!hit) return { input: part, unknown: true };
    // read the amount from what is left once the food's name is taken out ("omega 3" is a name, not 3 tablets)
    let s = ` ${part} `.replace(new RegExp(`\\s${hit.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?(?=\\s)`), ' ');
    let qty = null; let mass = null; let measure = null;
    // number + unit stuck together: 200g, 1.5kg, 250ml
    const m1 = s.match(/\s(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|gr|grams?|mg|oz|ounces?|lbs?|pounds?|ml|l|litres?|liters?|millilitres?|milliliters?)\s/);
    if (m1) { qty = Number(m1[1]); mass = MASS[m1[2]]; s = s.replace(m1[0], ' '); }
    if (qty === null) {
      const m2 = s.match(/\s(\d+(?:\.\d+)?|\d+\/\d+)\s/);
      if (m2) { qty = m2[1].includes('/') ? Number(m2[1].split('/')[0]) / Number(m2[1].split('/')[1]) : Number(m2[1]); s = s.replace(m2[0], ' '); }
      else { const w = Object.keys(WORDNUM).find((k) => new RegExp(`\\s${k}\\s`).test(s)); if (w) { qty = WORDNUM[w]; s = s.replace(new RegExp(`\\s${w}\\s`), ' '); if (/\shalf\s/.test(` ${part} `) && w !== 'half' && /\sand a half\s/.test(` ${part} `)) qty += 0.5; } }
      const mu = Object.keys(MEASURE).find((k) => new RegExp(`\\s${k}\\s`).test(s));
      if (mu) { measure = MEASURE[mu]; s = s.replace(new RegExp(`\\s${mu}\\s`), ' '); }
      const mm = Object.keys(MASS).find((k) => k.length > 1 && new RegExp(`\\s${k}\\s`).test(s));
      if (mm && !measure) { mass = MASS[mm]; s = s.replace(new RegExp(`\\s${mm}\\s`), ' '); }
    }
    const f = hit.f; const notes = [];
    // Supplements: counted in tablets; amounts are per tablet.
    if (f.kind === 'supplement' || f.per === 'unit') {
      let count = qty ?? 1;
      if (mass && f.unit && f.kind !== 'supplement') { count = Math.round(((qty ?? 1) * mass / f.unit) * 100) / 100; notes.push(`${round((qty ?? 1) * mass, 0)} g ≈ ${count} × ${f.serving || 'serving'}`); }
      else if (f.serving && count !== 1) notes.push(`${count} × ${f.serving}`);
      else if (f.serving) notes.push(f.serving);
      const n = {}; for (const [k, v] of Object.entries(f.n)) n[k] = v * count;
      if (f.est) notes.push(f.restaurant ? 'estimate built from the restaurant’s listed parts' : f.dish ? 'typical home recipe' : 'estimate');
      return { input: part, name: f.name, kind: f.kind, count, own: !!f.own, est: !!f.est, q: f.q || (f.kind === 'supplement' ? 'own' : 'database'), grams: f.unit ? round(f.unit * count, 0) : null, nutrients: n, notes };
    }
    let grams;
    if (mass) grams = (qty ?? 1) * mass;
    else if (measure && measure !== 'small' && measure !== 'medium' && measure !== 'large' && measure !== 'piece' && measure !== 'serving' && measure !== 'pill') {
      const per = { cup: f.cup || 240, tbsp: f.tbsp || 15, tsp: f.tsp || (f.tbsp ? f.tbsp / 3 : 5), katori: f.katori || 150, bowl: f.katori ? f.katori * 1.6 : 250, plate: f.plate || 300, scoop: f.scoop || 30, handful: 30 }[measure];
      grams = (qty ?? 1) * per; notes.push(`${qty ?? 1} ${measure} ≈ ${round(grams, 0)} g`);
    } else if (f.unit) {
      const size = measure === 'small' ? 0.75 : measure === 'large' ? 1.3 : 1;
      if (qty !== null && qty >= 20 && f.unit < 20 && !measure) { grams = qty; notes.push(`read ${qty} as grams`); }
      else { grams = (qty ?? 1) * f.unit * size; notes.push(`${qty ?? 1} ${measure && measure !== 'piece' ? `${measure} ` : ''}≈ ${round(grams, 0)} g`); }
    } else if (qty !== null && qty >= 10) { grams = qty; notes.push(`read ${qty} as grams`); }
    else { grams = (qty ?? 1) * (f.cup ? f.cup * 0.75 : f.katori || 150); notes.push(`${qty ?? 1} serving ≈ ${round(grams, 0)} g`); }
    if (!f.own && !f.raw && !f.dry && !/\b(raw|cooked)\b/i.test(f.name) && !f.est && /,/.test(f.name)) { /* plain name */ }
    if (!f.own && /cooked/i.test(f.name) && !/\b(cooked|boiled|steamed|grilled|roast|fried)\b/.test(part)) notes.push('assumed cooked');
    if (!f.own && f.dry && !/\b(dry|raw|uncooked)\b/.test(part)) notes.push('assumed dry weight');
    if (f.est) notes.push('home-style estimate');
    const factor = f.per === '100g' ? grams / 100 : 1;
    const n = {}; for (const [k, v] of Object.entries(f.n)) n[k] = v * factor;
    return { input: part, name: f.name, kind: 'food', grams: round(grams, 0), own: !!f.own, est: !!f.est, q: f.q || 'database', nutrients: n, notes };
  }

  /** Reads a whole meal. Returns { items, unknown } — unknown are the parts no food matched. */
  function parseMeal(text, custom = [], opts = {}) {
    const cat = catalog(custom);
    const items = []; const unknown = [];
    for (const p of splitParts(text)) { const r = readPart(p, cat, !!opts.recipe); if (r.unknown) unknown.push(p); else items.push(r); }
    return { items, unknown };
  }

  function addUp(itemsList) {
    const t = {}; for (const k of KEYS) t[k] = 0;
    for (const it of itemsList) for (const [k, v] of Object.entries(it.nutrients || {})) if (k in t) t[k] += Number(v) || 0;
    return t;
  }

  /** Daily targets for a profile: { sex: 'man'|'woman', protein, kcal, overrides: {key: value} }. */
  function targets(profile = {}) {
    const sex = profile.sex === 'woman' ? 'woman' : 'man';
    const out = {};
    for (const n of NUTRIENTS) out[n.key] = n[sex];
    out.protein = Number(profile.protein) > 0 ? Number(profile.protein) : 150;
    if (Number(profile.kcal) > 0) out.kcal = Number(profile.kcal);
    for (const [k, v] of Object.entries(profile.overrides || {})) if (k in out && Number(v) > 0) out[k] = Number(v);
    return out;
  }

  /** A day's totals against targets: what you've had, what is left, and what is over a limit. */
  /** low: a goal under 60% of its target (shown in red); yours: a target you set yourself. */
  function daySummary(totals, tg, profile = {}) {
    const own = { ...(profile.overrides || {}), ...(profile.protein ? { protein: 1 } : {}), ...(profile.kcal ? { kcal: 1 } : {}) };
    return NUTRIENTS.map((n) => {
      const have = totals[n.key] || 0; const target = tg[n.key];
      const dec = n.unit === 'g' && n.key !== 'omega3' ? 0 : n.key === 'omega3' || (target && target < 10) ? 1 : 0;
      const pct = target ? Math.round((have / target) * 100) : null;
      return { key: n.key, name: n.name, unit: n.unit, group: n.group, kind: n.kind, have: round(have, dec + (have < 10 && n.unit !== 'kcal' ? 1 : 0)), target, pct,
        left: target && n.kind === 'goal' ? round(Math.max(0, target - have), dec) : null, over: target && n.kind === 'limit' && have > target ? round(have - target, 0) : null,
        low: !!(target && n.kind === 'goal' && n.key !== 'kcal' && pct < 60), yours: n.key in own, reference: n[profile.sex === 'woman' ? 'woman' : 'man'] };
    });
  }

  // ---- how sure a number is: label (scanned or typed from the package) > recipe (your ingredients) > database / chart > estimate
  const QUALITY = { label: { rank: 4, text: 'label' }, own: { rank: 4, text: 'your food' }, recipe: { rank: 3, text: 'recipe' }, database: { rank: 2, text: 'database' }, chart: { rank: 2, text: 'nutrition chart' }, estimate: { rank: 1, text: 'estimate' } };
  /** The least sure source among a meal's foods, e.g. 'estimate' when one food was guessed. Null for meals read before 0.11.2. */
  function mealQuality(items) {
    let worst = null;
    for (const it of items || []) { if (!it.q || !QUALITY[it.q]) return null; if (!worst || QUALITY[it.q].rank < QUALITY[worst].rank) worst = it.q; }
    return worst;
  }

  // ---- a Canadian Nutrition Facts table, typed in: amounts per serving → a food of yours (per 100 g, with the serving weight)
  const LABEL_FIELDS = [['kcal', 'Calories', 'kcal'], ['fat', 'Fat', 'g'], ['satfat', 'Saturated fat', 'g'], ['carbs', 'Carbohydrate', 'g'], ['fibre', 'Fibre', 'g'], ['sugar', 'Sugars', 'g'], ['protein', 'Protein', 'g'],
    ['cholesterol', 'Cholesterol', 'mg'], ['sodium', 'Sodium', 'mg'], ['potassium', 'Potassium', 'mg'], ['calcium', 'Calcium', 'mg'], ['iron', 'Iron', 'mg'],
    ['vitD', 'Vitamin D', 'mcg'], ['vitA', 'Vitamin A', 'mcg'], ['vitC', 'Vitamin C', 'mg'], ['b12', 'Vitamin B12', 'mcg'], ['magnesium', 'Magnesium', 'mg'], ['zinc', 'Zinc', 'mg']];
  function labelToFood({ name, servingText, servingG, per = {}, aliases = [], source = 'label', barcode = null }) {
    const g = Number(servingG);
    if (!(g > 0 && g < 5000)) throw new Error('Enter the serving size in grams or ml, as on the label (e.g. 250 for 250 ml)');
    const n = {};
    for (const [k] of LABEL_FIELDS) { const v = per[k]; if (v === '' || v === null || v === undefined) continue; const num = Number(v); if (!(num >= 0 && num < 100000)) throw new Error(`Check the number for ${LABEL_FIELDS.find((x) => x[0] === k)[1]}`); if (num) n[k] = round((num / g) * 100, 3); }
    if (!Object.keys(n).length) throw new Error('Enter at least the calories from the label');
    const nm = String(name || '').replace(/\s+/g, ' ').trim();
    if (nm.length < 2) throw new Error('Give the food a name');
    const st = String(servingText || '').trim().slice(0, 60) || `${g} g`;
    return { kind: 'food', name: nm.slice(0, 60), aliases, per: '100g', unitG: g, serving: st, cupG: /\bcup\b/i.test(st) ? g : null, nutrients: n, source, barcode };
  }

  /** An Open Food Facts product (api/v2/product/<code>.json) → label numbers per serving, ready to check and save. Amounts there are in grams per 100 g. */
  function fromOpenFoodFacts(json, code) {
    const p = json && json.product; if (!p || json.status === 0) return null;
    const nu = p.nutriments || {};
    const SCALE = { kcal: 1, fat: 1, satfat: 1, carbs: 1, fibre: 1, sugar: 1, protein: 1, cholesterol: 1000, sodium: 1000, potassium: 1000, calcium: 1000, iron: 1000, vitD: 1e6, vitA: 1e6, vitC: 1000, b12: 1e6, magnesium: 1000, zinc: 1000 };
    const KEY = { kcal: 'energy-kcal', fat: 'fat', satfat: 'saturated-fat', carbs: 'carbohydrates', fibre: 'fiber', sugar: 'sugars', protein: 'proteins', cholesterol: 'cholesterol', sodium: 'sodium', potassium: 'potassium', calcium: 'calcium', iron: 'iron', vitD: 'vitamin-d', vitA: 'vitamin-a', vitC: 'vitamin-c', b12: 'vitamin-b12', magnesium: 'magnesium', zinc: 'zinc' };
    let sg = Number(p.serving_quantity); const unit = String(p.serving_quantity_unit || '').toLowerCase();
    if (!(sg > 0) || (unit && !['g', 'ml'].includes(unit))) sg = null;
    const per100 = {}; const perServing = {};
    for (const [k, off] of Object.entries(KEY)) {
      let v100 = nu[`${off}_100g`]; let vs = nu[`${off}_serving`];
      if (k === 'kcal' && v100 === undefined && nu['energy_100g'] !== undefined && (nu['energy_unit'] || 'kJ') === 'kJ') v100 = nu['energy_100g'] / 4.184;
      if (v100 !== undefined && v100 !== '' && !Number.isNaN(Number(v100))) per100[k] = Number(v100) * SCALE[k];
      if (vs !== undefined && vs !== '' && !Number.isNaN(Number(vs))) perServing[k] = Number(vs) * SCALE[k];
    }
    if (!Object.keys(per100).length && !Object.keys(perServing).length) return { code, name: p.product_name || '', brand: p.brands || '', empty: true };
    const servingG = sg || (Object.keys(per100).length ? 100 : null);
    const per = {};
    for (const [k] of LABEL_FIELDS) {
      const v = servingG && per100[k] !== undefined ? (per100[k] * servingG) / 100 : perServing[k];
      if (v !== undefined) per[k] = round(v, k === 'kcal' || ['sodium', 'potassium', 'calcium', 'cholesterol', 'magnesium'].includes(k) ? 0 : 1);
    }
    const brand = String(p.brands || '').split(',')[0].trim();
    const name = [brand, p.product_name || p.generic_name || ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    return { code, name, brand, servingText: p.serving_size || (servingG === 100 ? '100 g' : ''), servingG, per, empty: false };
  }

  /** Your own recipe: ingredients in words, how many servings the pot makes, and (if you weighed it) the cooked weight. */
  function recipeToFood({ name, ingredients, servings, servingName, cookedG, aliases = [], custom = [] }) {
    const nm = String(name || '').replace(/\s+/g, ' ').trim(); if (nm.length < 2) throw new Error('Give the recipe a name');
    const k = Number(servings); if (!(k > 0 && k <= 100)) throw new Error('Say how many servings the recipe makes');
    const r = parseMeal(ingredients, custom.filter((c) => c.name !== nm), { recipe: true });
    if (r.unknown.length) throw new Error(`MAYA doesn’t know: ${r.unknown.join(', ')}. Add an amount in grams, change the word, or add it as a food first.`);
    if (!r.items.length) throw new Error('List the ingredients, e.g. 250 g toor dal, 2 tomatoes, 1 tbsp oil');
    const tot = addUp(r.items); const cg = cookedG === '' || cookedG == null ? null : Number(cookedG);
    if (cg !== null && !(cg > 0 && cg < 50000)) throw new Error('Enter the cooked weight in grams, or leave it empty');
    const sv = String(servingName || 'serving').trim().slice(0, 30) || 'serving';
    const n = {}; const unitG = cg ? round(cg / k, 0) : null;
    for (const [key, v] of Object.entries(tot)) if (v) n[key] = cg ? round((v / cg) * 100, 3) : round(v / k, 3);
    return { food: { kind: 'food', name: nm.slice(0, 60), aliases: [...aliases, nm.toLowerCase()], per: cg ? '100g' : 'unit', unitG, serving: `1 ${sv}${unitG ? ` (${unitG} g)` : ''}`, nutrients: n, source: 'recipe' },
      perServing: Object.fromEntries(Object.entries(tot).map(([key, v]) => [key, round(v / k, 1)])), items: r.items };
  }

  const ENGINE = 5; // bump when foods are added, so meals with unknown foods are read again
  const api = { QUALITY, mealQuality, LABEL_FIELDS, labelToFood, fromOpenFoodFacts, recipeToFood, TAGS, OATS_RECIPE, DISHES, ENGINE, NUTRIENTS, KEYS, FOODS, RESTAURANT, SUPPLEMENTS, parseMeal, addUp, targets, daySummary, catalog, norm, splitParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MayaNutrition = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
