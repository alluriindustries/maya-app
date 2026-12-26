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
    F('Chicken curry', ['chicken curry', 'butter chicken', 'chicken masala'], { est: true, katori: 150 }, [150, 13, 4, 9, 1, 1.5, 2.5, 400, 250, 25, 1, 20, 1, 40, 3, 0.1, 1, 8, 0.06, 0.12, 5, 0.3, 10, 0.2, 0.1, 55, 12, 130]),
    F('Chicken biryani', ['biryani', 'chicken biryani'], { est: true, cup: 200, plate: 350 }, [170, 8.5, 20, 6, 1, 1, 2, 350, 180, 20, 1, 20, 1, 30, 1, 0.1, 0.5, 3, 0.1, 0.08, 3, 0.2, 15, 0.2, 0.05, 30, 10, 100]),
    F('Turkey breast, cooked', ['turkey', 'turkey breast'], {}, [147, 30.1, 0, 2.1, 0, 0, 0.6, 99, 249, 9, 0.7, 32, 1.4, 0, 0, 0.1, 0.1, 0, 0.04, 0.13, 11.8, 0.81, 6, 0.4, 0.03, 80, 30.2, 230]),
    F('Ground beef, cooked', ['beef', 'ground beef', 'minced beef', 'beef mince'], {}, [250, 25.9, 0, 15.4, 0, 0, 5.9, 72, 318, 18, 2.6, 21, 6.3, 0, 0, 0.1, 0.4, 1.3, 0.05, 0.16, 5.4, 0.36, 9, 2.64, 0.05, 88, 21.6, 196]),
    F('Goat / mutton, cooked', ['mutton', 'goat', 'goat meat', 'mutton curry'], {}, [143, 27.1, 0, 3, 0, 0, 0.93, 86, 405, 17, 3.73, 25, 5.27, 0, 0, 0, 0.4, 0, 0.09, 0.61, 3.95, 0.3, 5, 1.19, 0.03, 75, 11.8, 201]),
    F('Salmon, cooked', ['salmon'], {}, [206, 22.1, 0, 12.4, 0, 0, 2.5, 61, 384, 15, 0.34, 30, 0.43, 69, 3.7, 13.1, 1.1, 0.5, 0.34, 0.14, 8, 0.65, 34, 2.8, 2.3, 63, 41.4, 252]),
    F('Tuna, canned in water', ['tuna', 'canned tuna'], { unit: 120 }, [116, 25.5, 0, 0.8, 0, 0, 0.23, 247, 237, 11, 1.53, 27, 0.77, 17, 0, 1.7, 0.33, 0.1, 0.03, 0.07, 13.3, 0.35, 4, 2.99, 0.27, 30, 80.4, 163]),
    F('Tilapia, cooked', ['tilapia', 'white fish', 'fish'], {}, [128, 26.2, 0, 2.7, 0, 0, 0.9, 56, 380, 14, 0.69, 34, 0.41, 0, 0, 3.7, 0.8, 1.4, 0.09, 0.07, 4.7, 0.12, 6, 1.86, 0.2, 57, 54.4, 204]),
    F('Shrimp, cooked', ['shrimp', 'prawns', 'prawn'], {}, [99, 24, 0.2, 0.3, 0, 0, 0.08, 111, 259, 70, 0.51, 39, 1.64, 0, 0, 0, 1.4, 0.3, 0.03, 0.02, 2.6, 0.1, 19, 1.66, 0.3, 189, 39.6, 237]),
    F('Sardines, canned in oil', ['sardines', 'sardine'], { unit: 12 }, [208, 24.6, 0, 11.5, 0, 0, 1.5, 307, 397, 382, 2.92, 39, 1.31, 32, 0, 4.8, 2.04, 2.6, 0.08, 0.23, 5.25, 0.17, 10, 8.94, 1.5, 142, 52.7, 490]),
    F('Egg', ['egg', 'eggs', 'boiled egg', 'boiled eggs', 'scrambled eggs', 'omelette', 'omelet', 'fried egg'], { unit: 50 }, [155, 12.6, 1.1, 10.6, 0, 1.1, 3.3, 124, 126, 50, 1.2, 10, 1.05, 149, 0, 2.2, 1.03, 0.3, 0.07, 0.51, 0.06, 0.12, 44, 1.11, 0.1, 373, 30.8, 172]),
    F('Egg white', ['egg white', 'egg whites'], { unit: 33, cup: 243 }, [52, 10.9, 0.7, 0.2, 0, 0.7, 0, 166, 163, 7, 0.08, 11, 0.03, 0, 0, 0, 0, 0, 0, 0.44, 0.1, 0, 4, 0.09, 0, 0, 20, 15]),
    F('Tofu, firm', ['tofu'], {}, [144, 17.3, 2.8, 8.7, 2.3, 0.6, 1.3, 14, 237, 683, 2.66, 58, 1.57, 9, 0.2, 0, 0.01, 2.4, 0.16, 0.1, 0.38, 0.09, 29, 0, 0.58, 0, 17.4, 190]),
    F('Paneer', ['paneer', 'cottage cheese indian'], { est: true }, [321, 25, 3.6, 25, 0, 2.6, 16, 18, 100, 480, 0.2, 30, 3, 200, 0, 0.3, 0.5, 2, 0.03, 0.3, 0.1, 0.07, 20, 0.8, 0.2, 80, 14, 300]),
    F('Lentils / dal, boiled', ['lentils', 'boiled lentils', 'moong', 'masoor', 'toor', 'lentil'], { cup: 198, katori: 150 }, [116, 9, 20.1, 0.4, 7.9, 1.8, 0.05, 2, 369, 19, 3.33, 36, 1.27, 0, 1.5, 0, 0.11, 1.7, 0.17, 0.07, 1.06, 0.18, 181, 0, 0.04, 0, 2.8, 180]),
    F('Dal (home style, with tadka)', ['dal', 'daal', 'dhal', 'dal tadka', 'dal fry', 'sambar dal'], { est: true, katori: 150, cup: 200 }, [105, 5.8, 13.5, 3.2, 3.5, 1, 0.5, 250, 230, 20, 1.6, 25, 0.8, 10, 2, 0, 0.4, 3, 0.1, 0.04, 0.6, 0.1, 80, 0, 0.05, 0, 1.5, 100]),
    F('Sambar', ['sambar', 'sambhar'], { est: true, katori: 150, cup: 200 }, [65, 3, 8, 2.2, 2, 2, 0.4, 300, 200, 30, 1, 20, 0.4, 40, 5, 0, 0.5, 5, 0.06, 0.04, 0.5, 0.1, 50, 0, 0.05, 0, 1, 50]),
    F('Chickpeas, cooked', ['chickpeas', 'chana', 'chole', 'garbanzo'], { cup: 164, katori: 150 }, [164, 8.9, 27.4, 2.6, 7.6, 4.8, 0.27, 7, 291, 49, 2.89, 48, 1.53, 1, 1.3, 0, 0.35, 4, 0.12, 0.06, 0.53, 0.14, 172, 0, 0.04, 0, 3.7, 168]),
    F('Kidney beans / rajma, cooked', ['rajma', 'kidney beans', 'red beans'], { cup: 177, katori: 150 }, [127, 8.7, 22.8, 0.5, 6.4, 0.3, 0.07, 1, 405, 35, 2.22, 42, 1, 0, 1.2, 0, 0.03, 8.4, 0.16, 0.06, 0.58, 0.12, 130, 0, 0.17, 0, 1.2, 142]),
    F('Black beans, cooked', ['black beans'], { cup: 172 }, [132, 8.9, 23.7, 0.5, 8.7, 0.3, 0.14, 1, 355, 27, 2.1, 70, 1.12, 0, 0, 0, 0.87, 3.3, 0.24, 0.06, 0.5, 0.07, 149, 0, 0.1, 0, 1.2, 140]),
    F('Hummus', ['hummus'], { tbsp: 15 }, [166, 7.9, 14.3, 9.6, 6, 0.3, 1.4, 379, 228, 38, 2.44, 71, 1.83, 1, 0, 0, 0.75, 3, 0.18, 0.06, 0.58, 0.4, 83, 0, 0.17, 0, 2.4, 176]),
    F('White rice, cooked', ['rice', 'white rice', 'basmati rice', 'basmati', 'steamed rice', 'jeera rice'], { cup: 158, katori: 150 }, [130, 2.7, 28.2, 0.3, 0.4, 0.05, 0.08, 1, 35, 10, 0.2, 12, 0.5, 0, 0, 0, 0.04, 0, 0.02, 0.01, 0.4, 0.09, 3, 0, 0.01, 0, 7.5, 43]),
    F('Brown rice, cooked', ['brown rice'], { cup: 195, katori: 150 }, [123, 2.7, 25.6, 1, 1.6, 0.2, 0.26, 4, 86, 3, 0.6, 39, 0.7, 0, 0, 0, 0.17, 0.2, 0.18, 0.07, 2.6, 0.12, 9, 0, 0.01, 0, 5.8, 103]),
    F('Pasta, cooked', ['pasta', 'spaghetti', 'penne', 'macaroni', 'noodles'], { cup: 140 }, [158, 5.8, 30.9, 0.9, 1.8, 0.6, 0.17, 1, 44, 7, 1.28, 18, 0.51, 0, 0, 0, 0.06, 0.1, 0.27, 0.14, 1.68, 0.05, 107, 0, 0.02, 0, 26.4, 58]),
    F('Oats, dry', ['oats', 'rolled oats', 'oatmeal dry', 'dry oats', 'raw oats'], { dry: true, cup: 81 }, [379, 13.2, 67.7, 6.5, 10.1, 1, 1.1, 6, 362, 52, 4.3, 138, 3.6, 0, 0, 0, 0.42, 2, 0.46, 0.16, 1.1, 0.1, 32, 0, 0.1, 0, 28.9, 410]),
    F('Oatmeal, cooked with water', ['oatmeal', 'porridge', 'cooked oats'], { cup: 234 }, [71, 2.5, 12, 1.5, 1.7, 0.3, 0.3, 4, 70, 9, 0.9, 27, 1, 0, 0, 0, 0.08, 0.3, 0.08, 0.02, 0.23, 0.01, 6, 0, 0.02, 0, 5.4, 77]),
    F('Roti / chapati (whole wheat)', ['roti', 'rotis', 'chapati', 'chapatis', 'chapathi', 'phulka', 'phulkas'], { est: true, unit: 40 }, [264, 9.8, 50, 3.5, 7.5, 1.5, 0.6, 5, 270, 30, 3, 90, 2, 0, 0, 0, 0.5, 1.5, 0.35, 0.12, 4.3, 0.25, 35, 0, 0.05, 0, 30, 250]),
    F('Paratha', ['paratha', 'parathas', 'aloo paratha'], { est: true, unit: 80 }, [320, 7, 44, 13, 5, 1.5, 4.5, 400, 160, 30, 2.3, 60, 1.4, 50, 0, 0, 0.8, 3, 0.3, 0.1, 3.6, 0.15, 30, 0, 0.1, 15, 20, 180]),
    F('Naan', ['naan', 'nan bread'], { est: true, unit: 90 }, [310, 9, 50, 7, 2.2, 3.6, 1.6, 465, 125, 75, 3, 22, 0.7, 0, 0.1, 0, 0.3, 4, 0.6, 0.3, 4.7, 0.1, 100, 0.1, 0.2, 6, 20, 110]),
    F('Idli', ['idli', 'idlis', 'idly'], { est: true, unit: 40 }, [130, 4, 27, 0.6, 1.5, 0.5, 0.1, 250, 70, 20, 1, 20, 0.6, 0, 0, 0, 0.05, 1, 0.08, 0.05, 0.8, 0.05, 15, 0, 0.02, 0, 4, 60]),
    F('Dosa', ['dosa', 'dosas', 'plain dosa'], { est: true, unit: 80 }, [165, 3.9, 29, 3.7, 1.4, 0.5, 0.6, 300, 80, 15, 1, 20, 0.6, 0, 0, 0, 0.5, 2, 0.08, 0.05, 0.9, 0.05, 15, 0, 0.05, 0, 4, 60]),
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
    F('Yogurt / curd, plain', ['yogurt', 'yoghurt', 'curd', 'dahi', 'raita'], { cup: 245, katori: 150 }, [61, 3.5, 4.7, 3.3, 0, 4.7, 2.1, 46, 155, 121, 0.05, 12, 0.59, 27, 0.5, 0.1, 0.06, 0.2, 0.03, 0.14, 0.08, 0.03, 7, 0.37, 0.03, 13, 2.2, 95]),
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
    F('Olive oil', ['olive oil', 'oil', 'cooking oil'], { tbsp: 13.5 }, [884, 0, 0, 100, 0, 0, 13.8, 2, 1, 1, 0.56, 0, 0, 0, 0, 0, 14.4, 60.2, 0, 0, 0, 0, 0, 0, 0.76, 0, 0, 0]),
    F('Ghee', ['ghee'], { tbsp: 13 }, [876, 0.3, 0, 99.5, 0, 0, 61.9, 2, 5, 4, 0, 0, 0.01, 824, 0, 0, 2.8, 8.6, 0, 0, 0, 0, 0, 0, 1.45, 256, 0, 3]),
    F('Butter', ['butter'], { tbsp: 14 }, [717, 0.9, 0.1, 81.1, 0, 0.1, 51.4, 643, 24, 24, 0.02, 2, 0.09, 684, 0, 0, 2.32, 7, 0.01, 0.03, 0.04, 0, 3, 0.17, 0.3, 215, 1, 24]),
    F('Dark chocolate (70–85%)', ['dark chocolate', 'chocolate'], { unit: 10 }, [598, 7.8, 45.9, 42.6, 10.9, 24, 24.5, 20, 715, 73, 11.9, 228, 3.31, 2, 0, 0, 0.59, 7.3, 0.03, 0.08, 1.05, 0.04, 0, 0.28, 0.04, 3, 6.8, 308]),
    F('Sugar', ['sugar'], { tsp: 4.2, tbsp: 12.5 }, [387, 0, 100, 0, 0, 100, 0, 1, 2, 1, 0.05, 0, 0.01, 0, 0, 0, 0, 0, 0, 0.02, 0, 0, 0, 0, 0, 0, 0.6, 0]),
    F('Honey', ['honey'], { tbsp: 21 }, [304, 0.3, 82.4, 0, 0.2, 82.1, 0, 4, 52, 6, 0.42, 2, 0.22, 0, 0.5, 0, 0, 0, 0, 0.04, 0.12, 0.02, 2, 0, 0, 0, 0.8, 4]),
    F('Orange juice', ['orange juice', 'juice'], { cup: 250 }, [45, 0.7, 10.4, 0.2, 0.2, 8.4, 0.02, 1, 200, 11, 0.2, 11, 0.05, 10, 50, 0, 0.04, 0.1, 0.09, 0.03, 0.4, 0.04, 30, 0, 0.01, 0, 0.1, 17]),
    F('Chai (with milk and sugar)', ['chai', 'tea', 'masala chai', 'milk tea'], { est: true, cup: 150 }, [45, 1.5, 6.5, 1.5, 0, 6, 1, 20, 80, 55, 0.05, 8, 0.2, 15, 0, 0.3, 0.02, 0.1, 0.02, 0.08, 0.1, 0.02, 3, 0.2, 0, 4, 1.5, 45]),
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
    U('Tim Hortons medium double-double', ['double double', 'medium double double', 'double-double', 'two cream two sugar', '2 cream 2 sugar'], { unit: 425 },
      { kcal: 194, protein: 2, carbs: 22, fat: 12, sugar: 18, satfat: 7, sodium: 30, potassium: 270, calcium: 60, cholesterol: 40 }),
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
      const count = qty ?? 1;
      const n = {}; for (const [k, v] of Object.entries(f.n)) n[k] = v * count;
      if (f.est) notes.push(f.restaurant ? 'estimate built from the restaurant’s listed parts' : 'estimate');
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
  function daySummary(totals, tg) {
    return NUTRIENTS.map((n) => {
      const have = totals[n.key] || 0; const target = tg[n.key];
      const dec = n.unit === 'g' && n.key !== 'omega3' ? 0 : n.key === 'omega3' || (target && target < 10) ? 1 : 0;
      const pct = target ? Math.round((have / target) * 100) : null;
      return { key: n.key, name: n.name, unit: n.unit, group: n.group, kind: n.kind, have: round(have, dec + (have < 10 && n.unit !== 'kcal' ? 1 : 0)), target, pct,
        left: target && n.kind === 'goal' ? round(Math.max(0, target - have), dec) : null, over: target && n.kind === 'limit' && have > target ? round(have - target, 0) : null };
    });
  }

  const ENGINE = 2; // bump when foods are added, so meals with unknown foods are read again
  const api = { ENGINE, NUTRIENTS, KEYS, FOODS, RESTAURANT, SUPPLEMENTS, parseMeal, addUp, targets, daySummary, catalog, norm, splitParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MayaNutrition = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
