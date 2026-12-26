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
    F('Olive oil', ['olive oil', 'oil', 'cooking oil'], { tbsp: 13.5 }, [884, 0, 0, 100, 0, 0, 13.8, 2, 1, 1, 0.56, 0, 0, 0, 0, 0, 14.4, 60.2, 0, 0, 0, 0, 0, 0, 0.76, 0, 0, 0]),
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
    D("Roti with ghee", ["roti with ghee", "chapati with ghee", "ghee roti"], "1 medium", 45, 160, 3.5, 22, 6, 'Y'),
    D("Jowar roti", ["jowar roti", "jowar bhakri"], "1 medium", 40, 118, 3, 24, 1, 'Y'),
    D("Bajra roti", ["bajra roti", "bajra bhakri"], "1 medium", 45, 130, 4, 25, 2, 'Y'),
    D("Ragi roti", ["ragi roti", "nachni roti"], "1 medium", 40, 95, 3, 19, 1, 'Y'),
    D("Plain paratha", ["paratha", "parathas", "plain paratha", "tawa paratha"], "1 medium", 70, 245, 5, 33, 10, 'Y'),
    D("Aloo paratha", ["aloo paratha", "aalu paratha", "potato paratha"], "1 medium", 100, 290, 6, 40, 12, 'Y'),
    D("Paneer paratha", ["paneer paratha"], "1 medium", 100, 290, 11, 28, 14, 'R'),
    D("Methi paratha", ["methi paratha"], "1 paratha", 60, 135, 3.9, 18, 5.5, 'N'),
    D("Gobi paratha", ["gobi paratha"], "1 paratha", 90, 180, 4.5, 25, 7, 'W'),
    D("Mooli paratha", ["mooli paratha"], "1 paratha", 90, 180, 4.5, 25, 7, 'W'),
    D("Thepla", ["thepla", "theplas", "methi thepla"], "1 thepla", 40, 120, 3.2, 16, 5, 'W'),
    D("Butter naan", ["butter naan"], "1 medium", 100, 320, 8, 48, 10, 'Y'),
    D("Naan", ["naan", "nan", "plain naan"], "1 naan", 70, 175, 5.5, 32, 2.5, 'W'),
    D("Tandoori roti", ["tandoori roti"], "1 medium", 60, 165, 5, 31, 2, 'Y'),
    D("Puri", ["puri", "puris", "poori", "pooris"], "1 puri", 30, 145, 2.5, 16, 8, 'Y'),
    D("Bhatura", ["bhatura", "bhature"], "1 bhatura", 60, 185, 4, 24, 8, 'W'),
    D("Luchi", ["luchi", "luchis"], "1 luchi", 25, 110, 2, 13, 6, 'E'),
    D("Kuttu puri", ["kuttu puri", "kuttu ki puri"], "1 puri", 30, 105, 2, 13, 5, 'W'),
    D("Steamed rice", ["rice", "white rice", "steamed rice", "plain rice", "chawal", "basmati rice", "basmati"], "1 katori cooked (150 g)", 150, 195, 4, 43, 0.3, 'Y'),
    D("Jeera rice", ["jeera rice"], "1 katori", 150, 245, 4, 43, 6, 'Y'),
    D("Vegetable pulao", ["veg pulao", "vegetable pulao", "pulao", "pulav"], "1 katori", 150, 255, 5.5, 42, 8, 'Y'),
    D("Vegetable biryani", ["veg biryani", "vegetable biryani"], "1 katori", 150, 320, 7, 48, 11, 'Y'),
    D("Chicken biryani", ["chicken biryani", "biryani"], "1 plate (250 g)", 250, 521, 25, 61, 19, 'Y'),
    D("Mutton biryani", ["mutton biryani", "goat biryani"], "1 plate (250 g)", 250, 560, 28, 60, 23, 'E'),
    D("Curd rice", ["curd rice", "thayir sadam", "dahi chawal"], "1 katori", 150, 205, 6, 32, 6, 'Y'),
    D("Lemon rice", ["lemon rice", "chitranna"], "1 katori", 150, 245, 4, 40, 8, 'Y'),
    D("Khichdi", ["khichdi", "khichri", "moong dal khichdi"], "1 katori", 180, 210, 9, 35, 4, 'Y'),
    D("Khichuri", ["khichuri"], "1 bowl", 200, 250, 9, 38, 7, 'E'),
    D("Bisi bele bath", ["bisi bele bath", "bisibelebath"], "1 cup", 200, 200, 6, 40, 2, 'E'),
    D("Pongal", ["pongal", "ven pongal"], "1 bowl", 200, 220, 6, 34, 7, 'E'),
    D("Sabudana khichdi", ["sabudana khichdi", "sabudana"], "1 bowl", 200, 508, 7.4, 75, 20, 'N'),
    D("Dal chawal", ["dal chawal", "dal rice"], "1 plate", 350, 275, 9, 50, 3, 'W'),
    D("Rajma chawal", ["rajma chawal", "rajma rice"], "1 plate", 400, 370, 13, 65, 6, 'W'),
    D("Chole bhature", ["chole bhature"], "1 plate", 350, 635, 17, 80, 28, 'W'),
    D("Poori bhaji", ["poori bhaji", "puri bhaji"], "1 plate", 300, 570, 11, 70, 27, 'W'),
    D("Dal tadka", ["dal", "daal", "dhal", "dal tadka", "toor dal", "arhar dal", "tuvar dal", "yellow dal"], "1 katori (150 g)", 150, 140, 8, 20, 3, 'Y'),
    D("Dal fry", ["dal fry"], "1 katori", 150, 180, 9, 22, 6, 'W'),
    D("Moong dal", ["moong dal", "mung dal"], "1 katori", 150, 132, 8.5, 19, 2, 'Y'),
    D("Masoor dal", ["masoor dal", "red lentil dal"], "1 katori", 150, 138, 9, 20, 2, 'Y'),
    D("Chana dal", ["chana dal"], "1 katori", 150, 165, 9.5, 24, 3, 'Y'),
    D("Dal makhani", ["dal makhani", "maa ki dal"], "1 katori", 150, 285, 9, 22, 17, 'Y'),
    D("Palak dal", ["palak dal", "dal palak"], "1 katori", 150, 150, 9, 19, 4, 'E'),
    D("Rajma", ["rajma", "rajma curry", "rajma masala"], "1 katori", 150, 175, 9, 26, 4, 'Y'),
    D("Chole", ["chole", "chana masala", "chole masala", "chickpea curry"], "1 katori", 150, 195, 9, 27, 6, 'Y'),
    D("Sambar", ["sambar", "sambhar"], "1 katori", 150, 105, 5, 15, 3, 'Y'),
    D("Rasam", ["rasam"], "1 katori", 150, 50, 1.8, 7.5, 1.3, 'W'),
    D("Kadhi", ["kadhi", "kadhi pakora"], "1 katori", 200, 100, 3.5, 9, 5.5, 'W'),
    D("Aloo gobi", ["aloo gobi"], "1 katori", 150, 160, 4, 18, 8, 'Y'),
    D("Bhindi sabzi", ["bhindi", "bhindi sabzi", "okra sabzi", "bhindi masala"], "1 katori", 150, 130, 3, 12, 8, 'Y'),
    D("Bhindi do pyaza", ["bhindi do pyaza"], "1 katori", 150, 140, 3, 14, 8, 'Y'),
    D("Mixed vegetable sabzi", ["mixed veg", "mixed veg sabzi", "mix veg", "sabzi", "vegetable curry"], "1 katori", 150, 125, 3, 14, 6, 'Y'),
    D("Baingan bharta", ["baingan bharta", "bharta", "eggplant bharta"], "1 katori", 150, 145, 3, 13, 9, 'Y'),
    D("Methi aloo", ["methi aloo", "aloo methi"], "1 katori", 150, 180, 4, 22, 8, 'Y'),
    D("Lauki sabzi", ["lauki", "lauki sabzi", "bottle gourd", "dudhi"], "1 katori", 150, 85, 2, 8, 6, 'Y'),
    D("Karela sabzi", ["karela", "karela sabzi", "bitter gourd"], "1 katori", 150, 110, 3, 12, 6, 'Y'),
    D("Aloo sabzi", ["aloo sabzi", "potato sabzi", "aloo curry"], "1 katori", 200, 185, 3, 24, 9, 'W'),
    D("Cabbage sabzi", ["cabbage sabzi", "patta gobi"], "1 katori", 200, 85, 2, 8, 5, 'W'),
    D("Aloo matar", ["aloo matar"], "1 bowl", 200, 280, 9.7, 30, 14, 'N'),
    D("Undhiyu", ["undhiyu"], "1 katori", 150, 250, 6, 22, 15, 'E'),
    D("Palak paneer", ["palak paneer", "saag paneer"], "1 katori", 150, 240, 12, 9, 18, 'Y'),
    D("Paneer butter masala", ["paneer butter masala", "paneer makhani", "butter paneer"], "1 katori", 150, 380, 14, 14, 30, 'Y'),
    D("Matar paneer", ["matar paneer", "mutter paneer"], "1 bowl", 200, 374, 18.3, 18, 25, 'N'),
    D("Kadai paneer", ["kadai paneer", "karahi paneer"], "1 bowl", 200, 344, 13.8, 12, 27, 'N'),
    D("Shahi paneer", ["shahi paneer"], "1 katori", 150, 380, 13, 14, 31, 'E'),
    D("Paneer bhurji", ["paneer bhurji"], "1 katori", 150, 290, 17, 6, 22, 'E'),
    D("Paneer tikka", ["paneer tikka"], "6 pieces (150 g)", 150, 280, 18, 8, 19, 'E'),
    D("Malai kofta", ["malai kofta"], "1 katori (2 koftas)", 200, 400, 9, 25, 30, 'E'),
    D("Soya chunks curry", ["soya chunks curry", "soya curry", "meal maker curry"], "1 bowl", 200, 184, 6.8, 12, 10, 'N'),
    D("Chicken curry", ["chicken curry", "homestyle chicken curry", "chicken gravy"], "1 katori (~200 g)", 200, 320, 29, 8, 19, 'N'),
    D("Butter chicken", ["butter chicken", "murgh makhani"], "1 katori (150 g)", 150, 340, 20, 10, 25, 'Y'),
    D("Chicken tikka masala", ["chicken tikka masala"], "1 katori", 180, 350, 24, 12, 23, 'E'),
    D("Chicken korma", ["chicken korma"], "1 bowl", 250, 513, 34, 12, 36, 'N'),
    D("Tandoori chicken", ["tandoori chicken"], "2 pieces (150 g)", 150, 245, 32, 3, 12, 'Y'),
    D("Chicken tikka", ["chicken tikka"], "1 serving (100 g)", 100, 180, 25, 4, 7, 'E'),
    D("Mutton curry", ["mutton curry", "goat curry", "mutton gravy"], "1 katori", 200, 340, 24, 8, 24, 'E'),
    D("Rogan josh", ["rogan josh"], "1 katori", 200, 360, 25, 8, 26, 'E'),
    D("Keema", ["keema", "kheema", "mutton keema", "chicken keema"], "1 katori", 150, 300, 22, 6, 21, 'E'),
    D("Kosha mangsho", ["kosha mangsho"], "1 katori", 200, 380, 26, 8, 28, 'E'),
    D("Fish curry", ["fish curry", "meen curry"], "1 bowl", 250, 282, 22.3, 8, 18, 'N'),
    D("Bengali fish curry", ["bengali fish curry", "macher jhol", "maacher jhol"], "1 bowl", 250, 340, 22.5, 6, 25, 'N'),
    D("Fish fry", ["fish fry", "tawa fish"], "1 piece (100 g)", 100, 220, 20, 6, 13, 'E'),
    D("Prawn curry", ["prawn curry", "shrimp curry", "jhinga curry"], "1 bowl", 250, 313, 24.4, 9, 20, 'N'),
    D("Egg curry", ["egg curry", "anda curry"], "2 eggs in gravy", 250, 280, 14, 10, 21, 'Y'),
    D("Egg bhurji", ["egg bhurji", "anda bhurji"], "1 bowl", 150, 130, 7.7, 3, 9.5, 'N'),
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
    D("Poha", ["poha", "kanda poha", "aloo poha"], "1 katori", 150, 250, 4.5, 42, 8, 'Y'),
    D("Besan chilla", ["besan chilla", "chilla", "cheela", "besan cheela"], "1 chilla", 75, 135, 7.5, 15, 5, 'Y'),
    D("Moong dal chilla", ["moong dal chilla", "moong chilla", "moong dal cheela"], "1 chilla", 80, 165, 9, 18, 5.5, 'Y'),
    D("Oats porridge in milk", ["oats porridge", "oats in milk", "milk oats"], "1 katori", 200, 210, 9, 28, 7, 'Y'),
    D("Dhokla", ["dhokla", "khaman", "khaman dhokla"], "1 piece", 35, 87, 5.4, 11, 2.5, 'N'),
    D("Khandvi", ["khandvi"], "6 pieces", 100, 150, 6, 15, 7, 'E'),
    D("Handvo", ["handvo"], "1 piece", 80, 190, 6, 24, 8, 'E'),
    D("Samosa", ["samosa", "samosas"], "1 medium", 70, 185, 3, 22, 10, 'Y'),
    D("Kachori", ["kachori"], "1 medium", 60, 250, 5, 28, 13, 'Y'),
    D("Pani puri", ["pani puri", "golgappa", "puchka"], "1 plate (6)", 120, 220, 4, 32, 8, 'Y'),
    D("Bhel puri", ["bhel", "bhel puri"], "1 plate", 120, 235, 5, 38, 8, 'Y'),
    D("Sev puri", ["sev puri"], "1 plate (6)", 120, 295, 5, 36, 14, 'W'),
    D("Vada pav", ["vada pav", "vada pao"], "1 piece", 150, 295, 8, 42, 11, 'Y'),
    D("Dabeli", ["dabeli"], "1 piece", 130, 280, 6, 40, 11, 'E'),
    D("Pav bhaji", ["pav bhaji"], "1 plate", 300, 480, 11, 60, 22, 'Y'),
    D("Veg momos", ["momos", "veg momos"], "1 plate (6)", 180, 245, 8, 36, 7, 'W'),
    D("Chicken momos", ["chicken momos"], "1 plate (6)", 180, 280, 15, 32, 10, 'E'),
    D("Chicken kathi roll", ["kathi roll", "chicken roll", "chicken kathi roll"], "1 roll", 200, 400, 20, 40, 17, 'E'),
    D("Aloo tikki", ["aloo tikki", "tikki"], "2 pieces", 120, 260, 4, 32, 13, 'E'),
    D("Pakora", ["pakora", "pakoras", "bhajji", "bhaji", "pakode"], "1 plate (6)", 120, 300, 6, 28, 18, 'E'),
    D("Namkeen / bhujia", ["namkeen", "bhujia", "mixture", "chivda"], "1 fistful (30 g)", 30, 160, 4, 14, 10, 'Y'),
    D("Chakli", ["chakli", "murukku"], "1 piece", 20, 90, 1.5, 10, 5, 'W'),
    D("Mathri", ["mathri"], "1 piece", 25, 115, 1.7, 12, 7, 'W'),
    D("Roasted makhana", ["makhana", "fox nuts", "phool makhana"], "1 cup", 30, 105, 3, 17, 2.5, 'W'),
    D("Maggi", ["maggi", "instant noodles"], "1 pack", 70, 270, 6, 38, 11, 'W'),
    D("Gulab jamun", ["gulab jamun", "gulab jamuns"], "1 medium", 40, 150, 2, 22, 6, 'Y'),
    D("Rasgulla", ["rasgulla", "rasgullas", "rosogolla"], "1 medium", 40, 110, 2, 22, 1.5, 'E'),
    D("Rasmalai", ["rasmalai", "ras malai"], "1 piece", 60, 150, 5, 18, 7, 'E'),
    D("Jalebi", ["jalebi", "jalebis"], "1 piece", 30, 120, 1, 20, 4.5, 'E'),
    D("Kheer", ["kheer", "payasam", "rice kheer"], "1 katori", 150, 240, 6, 36, 8, 'Y'),
    D("Burfi", ["burfi", "barfi"], "1 piece (50 g)", 50, 200, 5, 22, 11, 'Y'),
    D("Peda", ["peda", "pedha"], "1 piece", 30, 120, 3, 17, 4.5, 'W'),
    D("Besan ladoo", ["besan ladoo", "besan laddu"], "1 ladoo", 40, 168, 3.1, 18, 9.5, 'N'),
    D("Motichoor ladoo", ["motichoor ladoo", "boondi ladoo", "ladoo", "laddu"], "1 ladoo", 35, 115, 1.5, 15, 5.5, 'W'),
    D("Kaju katli", ["kaju katli", "kaju barfi"], "1 piece", 15, 50, 1, 6, 2.5, 'W'),
    D("Gajar halwa", ["gajar halwa", "gajar ka halwa", "carrot halwa"], "1 bowl", 150, 290, 5.2, 38, 13, 'N'),
    D("Suji halwa", ["suji halwa", "sheera", "halwa"], "1 katori", 120, 300, 4, 40, 14, 'E'),
    D("Soan papdi", ["soan papdi"], "1 piece", 25, 105, 1.5, 13, 5, 'W'),
    D("Gujiya", ["gujiya", "karanji"], "1 piece", 35, 130, 2, 15, 7, 'W'),
    D("Mysore pak", ["mysore pak"], "1 piece", 40, 220, 2, 20, 15, 'E'),
    D("Mishti doi", ["mishti doi"], "1 katori", 150, 180, 5, 28, 5, 'E'),
    D("Shrikhand", ["shrikhand"], "1 katori", 120, 250, 7, 35, 8, 'E'),
    D("Masala chai", ["chai", "tea", "masala chai", "milk tea", "cutting chai"], "1 cup (150 ml)", 150, 90, 2.5, 12, 3, 'Y'),
    D("Filter coffee", ["filter coffee", "south indian coffee"], "1 tumbler", 150, 105, 3, 13, 4.5, 'W'),
    D("Sweet lassi", ["lassi", "sweet lassi"], "1 glass", 250, 158, 5.7, 24, 4.5, 'N'),
    D("Salted lassi", ["salted lassi", "namkeen lassi"], "1 glass", 250, 100, 5, 8, 5, 'E'),
    D("Mango lassi", ["mango lassi"], "1 glass", 250, 220, 6, 35, 6, 'E'),
    D("Chaas", ["chaas", "buttermilk", "masala chaas", "mattha"], "1 glass", 250, 30, 2, 3, 1, 'W'),
    D("Nimbu pani", ["nimbu pani", "lemonade", "shikanji"], "1 glass", 250, 40, 0, 10, 0, 'W'),
    D("Badam milk", ["badam milk", "almond milk drink"], "1 glass", 250, 220, 8, 28, 9, 'E'),
    D("Coconut chutney", ["chutney", "coconut chutney", "chutneys"], "2 tbsp (30 g)", 30, 70, 1, 3, 6, 'E'),
    D("Cucumber raita", ["raita", "cucumber raita", "boondi raita"], "1 katori", 150, 90, 6.2, 6, 4.5, 'N'),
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
  const TAGS = [['quinoa', '150 g quinoa'], ['chicken', '200 g chicken'], ['chicken curry', '1 katori chicken curry'], ['curry', '1 katori mixed veg'], ['dal', '1 katori dal'],
    ['rice', '1 katori rice'], ['roti', '2 rotis'], ['broccoli', '100 g broccoli'], ['oatmeal', '1 cup oatmeal'], ['overnight oats', 'overnight oats'], ['omelette', '2 egg omelette'],
    ['eggs', '2 boiled eggs'], ['paneer', '100 g paneer'], ['greek yogurt', '150 g greek yogurt'], ['salad', '1 cup green salad'], ['psyllium', 'half tbsp psyllium husk'],
    ['B12', 'one B12 tablet'], ['omega 3', 'one omega 3 tablet'], ['whey', '1 scoop iso xp'], ['chai', '1 cup chai'], ['black coffee', 'a medium black coffee']];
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
      out.push({ name: c.name, aliases: [norm(c.name), ...(c.aliases || []).map(norm)].filter(Boolean), kind: c.kind || 'food', per: c.per || (c.kind === 'supplement' ? 'unit' : '100g'), unit: c.unitG || null, n: c.nutrients || c.n || {}, own: true, id: c.id });
    }
    for (const f of RESTAURANT) out.push({ name: f.name, aliases: f.aliases.map(norm), kind: 'food', per: 'unit', unit: f.unit || null, est: !!f.est, restaurant: true, n: f.n });
    for (const f of DISHES) out.push({ name: f.name, aliases: f.aliases.map(norm), kind: 'food', per: 'unit', unit: f.unit || null, est: true, dish: true, serving: f.serving, n: f.n });
    for (const f of FOODS) {
      const n = {}; KEYS.forEach((k, i) => { if (f.v[i]) n[k] = f.v[i]; });
      out.push({ name: f.name, aliases: f.aliases.map(norm), kind: 'food', per: '100g', unit: f.unit || null, cup: f.cup, tbsp: f.tbsp, tsp: f.tsp, katori: f.katori, plate: f.plate, scoop: f.scoop, raw: !!f.raw, dry: !!f.dry, est: !!f.est, n });
    }
    return out;
  }

  /** Finds the food a phrase names: the longest alias found in it, your own first when equally long. */
  function findFood(phrase, cat) {
    let best = null;
    for (const f of cat) for (const a of f.aliases) {
      if (!a) continue;
      const re = new RegExp(`(^|\\s)${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?(\\s|$)`);
      if (re.test(phrase) && (!best || a.length > best.alias.length || (a.length === best.alias.length && f.own && !best.f.own))) best = { f, alias: a };
    }
    if (!best) return null;
    // "raw spinach" when the plain word matched the cooked food: prefer a raw or dry version if there is one
    const rawWord = /\b(raw|uncooked|dry)\b/.test(phrase); const cookedWord = /\b(cooked|boiled|steamed)\b/.test(phrase);
    if (rawWord && !best.f.raw && !best.f.dry && !best.f.own) {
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

  function readPart(part, cat) {
    const hit = findFood(part, cat);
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
      return { input: part, name: f.name, kind: f.kind, count, own: !!f.own, est: !!f.est, grams: f.unit ? round(f.unit * count, 0) : null, nutrients: n, notes };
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
    return { input: part, name: f.name, kind: 'food', grams: round(grams, 0), own: !!f.own, est: !!f.est, nutrients: n, notes };
  }

  /** Reads a whole meal. Returns { items, unknown } — unknown are the parts no food matched. */
  function parseMeal(text, custom = []) {
    const cat = catalog(custom);
    const items = []; const unknown = [];
    for (const p of splitParts(text)) { const r = readPart(p, cat); if (r.unknown) unknown.push(p); else items.push(r); }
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

  const ENGINE = 3; // bump when foods are added, so meals with unknown foods are read again
  const api = { TAGS, OATS_RECIPE, DISHES, ENGINE, NUTRIENTS, KEYS, FOODS, RESTAURANT, SUPPLEMENTS, parseMeal, addUp, targets, daySummary, catalog, norm, splitParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MayaNutrition = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
