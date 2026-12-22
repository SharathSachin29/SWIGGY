import { PrismaClient } from "@prisma/client";
import { normalizeDishName } from "../src/lib/domain/matching";
import { calculateBatchEconomics } from "../src/lib/domain/economics";
import { evaluateMenuEligibility } from "../src/lib/domain/menu-discovery";
import { MENU_GRADUATION_THRESHOLDS } from "../src/lib/domain/constants";

const prisma = new PrismaClient();

function futureIsoDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

function nextSundayIso(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? 7 : 7 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function futureDateTime(hoursAhead: number): Date {
  return new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
}

export async function runSeed() {
  console.log("Resetting and seeding Swiggy Unlisted database...");

  // Clear in dependency order
  await prisma.unmetSearchLog.deleteMany();
  await prisma.mcpExecutionRecord.deleteMany();
  await prisma.menuRecommendation.deleteMany();
  await prisma.customerFeedback.deleteMany();
  await prisma.fulfilmentEvent.deleteMany();
  await prisma.productionBatch.deleteMany();
  await prisma.orderConfirmation.deleteMany();
  await prisma.restaurantQuotation.deleteMany();
  await prisma.dishRequest.deleteMany();
  await prisma.demandCampaign.deleteMany();
  await prisma.menuAvailabilityCheck.deleteMany();
  await prisma.restaurantMenuItem.deleteMany();
  await prisma.foodPreference.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.restaurant.deleteMany();
  await prisma.dishAlias.deleteMany();
  await prisma.dish.deleteMany();
  await prisma.regionalCuisine.deleteMany();
  await prisma.campus.deleteMany();
  await prisma.user.deleteMany();

  // 1. Campuses (clearly labelled simulated campuses)
  const chennaiCampus = await prisma.campus.create({
    data: {
      slug: "chennai-adyar-campus",
      name: "Adyar Engineering & Tech Campus (Simulated)",
      city: "Chennai",
      state: "Tamil Nadu",
      neighborhood: "Adyar / Guindy",
      latitude: 13.0067,
      longitude: 80.2206,
      searchRadiusKm: 4.0,
      addressLabel: "Hostel Zone, Sardar Patel Rd, Adyar, Chennai",
      simulatedStudentCount: 1240,
      isDemo: true,
    },
  });

  const bengaluruCampus = await prisma.campus.create({
    data: {
      slug: "bengaluru-koramangala-campus",
      name: "Koramangala Science Campus (Simulated)",
      city: "Bengaluru",
      state: "Karnataka",
      neighborhood: "Koramangala",
      latitude: 12.9352,
      longitude: 77.6245,
      searchRadiusKm: 4.0,
      addressLabel: "Campus Gate 2, 4th Block, Koramangala, Bengaluru",
      simulatedStudentCount: 980,
      isDemo: true,
    },
  });

  // 2. Regional Cuisines
  const cuisinesData = [
    {
      slug: "assamese",
      name: "Assamese",
      state: "Assam",
      region: "North-East India",
      description: "Light, herbaceous river-valley cooking using tangy elephant apple, alkaline khar, sesame, and mustard oil.",
    },
    {
      slug: "kerala",
      name: "Kerala",
      state: "Kerala",
      region: "South India",
      description: "Coastal coconut-forward curries, fermented rice hoppers, steamed puttu, and warming Malabar spices.",
    },
    {
      slug: "tamil-nadu",
      name: "Tamil Nadu",
      state: "Tamil Nadu",
      region: "South India",
      description: "Layered South Indian tiffin, Kongunadu pepper-roast curries, and vibrant street-style parottas.",
    },
    {
      slug: "bengali",
      name: "Bengali",
      state: "West Bengal",
      region: "East India",
      description: "Mustard-pungent fish curries, festive dal, crisp puffed luchis, and slow-cooked homestyle gravies.",
    },
    {
      slug: "karnataka",
      name: "Karnataka",
      state: "Karnataka",
      region: "South India",
      description: "Comforting lentil-rice bowls, coastal lacy dosas, and hearty millet and rice-flour flatbreads.",
    },
    {
      slug: "bihari",
      name: "Bihari",
      state: "Bihar",
      region: "East India",
      description: "Smoky roasted sattu dough, mustard-oil chokha mash, and wholesome rustic comfort plates.",
    },
  ];

  const cuisineMap = new Map<string, string>();
  for (const c of cuisinesData) {
    const created = await prisma.regionalCuisine.create({ data: c });
    cuisineMap.set(c.slug, created.id);
  }

  // 3. Regional Dish Knowledge Base
  const dishesSeed = [
    // ASSAM
    {
      slug: "masor-tenga",
      canonicalName: "Masor Tenga",
      cuisineSlug: "assamese",
      description: "Traditional Assamese light sour fish curry simmered with tangy tomatoes, elephant apple (ou tenga) or lemon, and delicate mustard-tempered broth. Served with steamed rice.",
      dietaryType: "NON_VEG",
      typicalIngredients: ["Rohu river fish", "Ripe tomatoes", "Elephant apple / lime", "Mustard oil", "Fenugreek seeds", "Green chili", "Steamed rice"],
      allergens: ["Fish", "Mustard"],
      originStates: ["Assam"],
      originCities: ["Guwahati", "Jorhat", "Dibrugarh", "Tezpur"],
      imageUrl: "/images/dishes/masor-tenga.jpg",
      estimatedPriceMin: 135,
      estimatedPriceMax: 165,
      isFeatured: true,
      prepComplexity: "MEDIUM",
      aliases: ["Maasor Tenga", "Assamese Fish Curry", "Tenga Maas", "Sour Fish Curry Assam", "Masor Tenga Bhaat"],
    },
    {
      slug: "khar",
      canonicalName: "Khar",
      cuisineSlug: "assamese",
      description: "Iconic Assamese opening course made with raw papaya and a mild alkaline extract (kolakhar), lightly infused with crushed ginger, black pepper, and fresh coriander.",
      dietaryType: "VEG",
      typicalIngredients: ["Raw green papaya", "Food-grade alkaline extract", "Ginger", "Black pepper", "Mustard oil", "Coriander"],
      allergens: ["Mustard"],
      originStates: ["Assam"],
      originCities: ["Guwahati", "Nagaon", "Jorhat"],
      imageUrl: "/images/dishes/khar.jpg",
      estimatedPriceMin: 110,
      estimatedPriceMax: 145,
      isFeatured: true,
      prepComplexity: "LOW",
      aliases: ["Omitaa Khar", "Papaya Khar", "Kola Khar", "Assamese Khar"],
    },
    {
      slug: "til-pitha",
      canonicalName: "Til Pitha",
      cuisineSlug: "assamese",
      description: "Hand-rolled crisp Bihu-style glutinous rice flour crepes generously filled with toasted black sesame seeds and warm palm jaggery.",
      dietaryType: "VEG",
      typicalIngredients: ["Bora saul (glutinous rice flour)", "Black sesame seeds", "Jaggery"],
      allergens: ["Sesame"],
      originStates: ["Assam"],
      originCities: ["Guwahati", "Sivasagar", "Tezpur", "Dibrugarh"],
      imageUrl: "/images/dishes/til-pitha.jpg",
      estimatedPriceMin: 90,
      estimatedPriceMax: 130,
      isFeatured: true,
      prepComplexity: "MEDIUM",
      aliases: ["Assamese Til Pitha", "Sesame Pitha", "Bihu Pitha", "Jaggery Rice Roll"],
    },
    {
      slug: "assamese-duck-curry",
      canonicalName: "Assamese-style Duck Curry",
      cuisineSlug: "assamese",
      description: "Slow-braised duck cooked with tender ash gourd (kumura), whole spices, crushed black pepper, and ginger-garlic. A celebratory Assamese weekend favourite.",
      dietaryType: "NON_VEG",
      typicalIngredients: ["Duck meat", "Ash gourd (kumura)", "Black pepper", "Bay leaf", "Ginger", "Mustard oil"],
      allergens: ["Mustard"],
      originStates: ["Assam"],
      originCities: ["Guwahati", "Jorhat", "Silchar"],
      imageUrl: "/images/dishes/duck-curry.jpg",
      estimatedPriceMin: 210,
      estimatedPriceMax: 260,
      isFeatured: false,
      prepComplexity: "HIGH",
      aliases: ["Hahor Mankho", "Kumura Hah", "Duck with Ash Gourd", "Assamese Duck"],
    },
    // KERALA
    {
      slug: "puttu-kadala-curry",
      canonicalName: "Puttu and Kadala Curry",
      cuisineSlug: "kerala",
      description: "Cylindrical steamed rice flour and grated coconut cake paired with deeply spiced roasted-coconut black chickpea curry.",
      dietaryType: "VEG",
      typicalIngredients: ["Rice flour", "Grated coconut", "Black chickpeas", "Shallots", "Curry leaves", "Coconut oil"],
      allergens: [],
      originStates: ["Kerala"],
      originCities: ["Kochi", "Thiruvananthapuram", "Kozhikode", "Thrissur"],
      imageUrl: "/images/dishes/puttu-kadala.jpg",
      estimatedPriceMin: 110,
      estimatedPriceMax: 145,
      isFeatured: true,
      prepComplexity: "LOW",
      aliases: ["Puttu Kadala", "Steamed Puttu", "Kerala Puttu"],
    },
    {
      slug: "appam-and-stew",
      canonicalName: "Appam and Stew",
      cuisineSlug: "kerala",
      description: "Fermented lacy-edged rice hoppers with soft centres, served alongside silky coconut-milk vegetable stew perfumed with cardamom and cloves.",
      dietaryType: "VEG",
      typicalIngredients: ["Fermented rice batter", "Coconut milk", "Carrots", "Potatoes", "Whole spices", "Curry leaves"],
      allergens: [],
      originStates: ["Kerala"],
      originCities: ["Kochi", "Kottayam", "Thrissur"],
      imageUrl: "/images/dishes/appam-stew.jpg",
      estimatedPriceMin: 120,
      estimatedPriceMax: 160,
      isFeatured: true,
      prepComplexity: "MEDIUM",
      aliases: ["Appam Ishtu", "Palappam Stew", "Kerala Appam"],
    },
    {
      slug: "kerala-fish-curry",
      canonicalName: "Kerala-style Fish Curry",
      cuisineSlug: "kerala",
      description: "Tangy scarlet Malabar fish curry braised in earthen pots with kudampuli (kokum), Kashmiri red chili, fenugreek, and coconut oil.",
      dietaryType: "NON_VEG",
      typicalIngredients: ["Kingfish / seer fish", "Kudampuli", "Red chili", "Shallots", "Curry leaves", "Coconut oil"],
      allergens: ["Fish"],
      originStates: ["Kerala"],
      originCities: ["Kottayam", "Kochi", "Kozhikode", "Alappuzha"],
      imageUrl: "/images/dishes/kerala-fish-curry.jpg",
      estimatedPriceMin: 155,
      estimatedPriceMax: 195,
      isFeatured: false,
      prepComplexity: "MEDIUM",
      aliases: ["Meen Curry", "Kottayam Fish Curry", "Malabar Fish Curry"],
    },
    // TAMIL NADU
    {
      slug: "kothu-parotta",
      canonicalName: "Kothu Parotta",
      cuisineSlug: "tamil-nadu",
      description: "Flaky shredded layered parotta tossed on a hot iron griddle with spiced salna gravy, crisp onions, curry leaves, and roasted spices.",
      dietaryType: "EGGETARIAN",
      typicalIngredients: ["Layered parotta", "Egg", "Salna gravy", "Shallots", "Curry leaves", "Black pepper"],
      allergens: ["Gluten", "Eggs"],
      originStates: ["Tamil Nadu"],
      originCities: ["Chennai", "Madurai", "Coimbatore", "Tiruchirappalli"],
      imageUrl: "/images/dishes/kothu-parotta.jpg",
      estimatedPriceMin: 110,
      estimatedPriceMax: 155,
      isFeatured: false,
      prepComplexity: "LOW",
      aliases: ["Madurai Kothu Parotta", "Egg Kothu Parotta", "Kothu"],
    },
    {
      slug: "paniyaram",
      canonicalName: "Paniyaram",
      cuisineSlug: "tamil-nadu",
      description: "Golden crispy-exterior, fluffy-interior fermented rice-lentil dumplings tempered with mustard, green chili, and shallots, served with kara chutney.",
      dietaryType: "VEG",
      typicalIngredients: ["Fermented idli batter", "Shallots", "Mustard seeds", "Curry leaves", "Chana dal"],
      allergens: ["Mustard"],
      originStates: ["Tamil Nadu"],
      originCities: ["Chennai", "Madurai", "Karaikudi", "Coimbatore"],
      imageUrl: "/images/dishes/paniyaram.jpg",
      estimatedPriceMin: 80,
      estimatedPriceMax: 120,
      isFeatured: false,
      prepComplexity: "LOW",
      aliases: ["Kuzhi Paniyaram", "Kara Paniyaram", "Paddu"],
    },
    {
      slug: "kongunadu-chicken-curry",
      canonicalName: "Kongunadu-style Chicken Curry",
      cuisineSlug: "tamil-nadu",
      description: "Aromatic western Tamil Nadu chicken curry grounded with fresh grated coconut, poppy seeds, shallots, fennel, and crushed black pepper.",
      dietaryType: "NON_VEG",
      typicalIngredients: ["Chicken", "Fresh coconut", "Small onions", "Fennel", "Black pepper", "Curry leaves"],
      allergens: [],
      originStates: ["Tamil Nadu"],
      originCities: ["Coimbatore", "Salem", "Erode", "Tiruppur"],
      imageUrl: "/images/dishes/kongunadu-chicken.jpg",
      estimatedPriceMin: 150,
      estimatedPriceMax: 190,
      isFeatured: false,
      prepComplexity: "MEDIUM",
      aliases: ["Kongu Kozhi Kuzhambu", "Kongunadu Chicken", "Coimbatore Chicken Curry"],
    },
    // WEST BENGAL
    {
      slug: "shorshe-ilish",
      canonicalName: "Shorshe Ilish",
      cuisineSlug: "bengali",
      description: "Signature Bengali celebratory dish of tender hilsa fish gently poached in a silky pungent black-and-yellow mustard paste with green chilies.",
      dietaryType: "NON_VEG",
      typicalIngredients: ["Hilsa (ilish) fish", "Yellow & black mustard", "Mustard oil", "Green chilies", "Nigella seeds"],
      allergens: ["Fish", "Mustard"],
      originStates: ["West Bengal"],
      originCities: ["Kolkata", "Howrah", "Siliguri", "Durgapur"],
      imageUrl: "/images/dishes/shorshe-ilish.jpg",
      estimatedPriceMin: 240,
      estimatedPriceMax: 320,
      isFeatured: true,
      prepComplexity: "HIGH",
      aliases: ["Sorshe Ilish", "Mustard Hilsa", "Ilish Bhapa", "Bengali Hilsa Curry"],
    },
    {
      slug: "cholar-dal",
      canonicalName: "Cholar Dal",
      cuisineSlug: "bengali",
      description: "Mildly sweet festive Bengali Bengal-gram dal simmered with golden fried coconut chips, whole garam masala, ghee, and dried red chili.",
      dietaryType: "VEG",
      typicalIngredients: ["Chana dal", "Fried coconut chips", "Ghee", "Raisins", "Bay leaf", "Cumin"],
      allergens: ["Dairy"],
      originStates: ["West Bengal"],
      originCities: ["Kolkata", "Howrah", "Durgapur"],
      imageUrl: "/images/dishes/cholar-dal.jpg",
      estimatedPriceMin: 95,
      estimatedPriceMax: 130,
      isFeatured: false,
      prepComplexity: "LOW",
      aliases: ["Narkel Cholar Dal", "Bengali Chana Dal"],
    },
    {
      slug: "luchi-alur-dom",
      canonicalName: "Luchi and Alur Dom",
      cuisineSlug: "bengali",
      description: "Pillow-soft golden puffed white-flour luchis paired with slow-roasted spiced baby potato curry finished with roasted cumin and ghee.",
      dietaryType: "VEG",
      typicalIngredients: ["Refined flour", "Baby potatoes", "Ginger", "Roasted cumin", "Ghee", "Whole spices"],
      allergens: ["Gluten", "Dairy"],
      originStates: ["West Bengal"],
      originCities: ["Kolkata", "Howrah", "Asansol", "Siliguri"],
      imageUrl: "/images/dishes/luchi-alur-dom.jpg",
      estimatedPriceMin: 115,
      estimatedPriceMax: 149,
      isFeatured: true,
      prepComplexity: "MEDIUM",
      aliases: ["Luchi Aloo Dum", "Bengali Luchi", "Alur Dom Luchi"],
    },
    // KARNATAKA
    {
      slug: "bisi-bele-bath",
      canonicalName: "Bisi Bele Bath",
      cuisineSlug: "karnataka",
      description: "Hearty one-pot Karnataka rice, toor dal, and seasonal vegetable mash infused with freshly ground spice blend, tamarind, ghee, and crisp boondi.",
      dietaryType: "VEG",
      typicalIngredients: ["Rice", "Toor dal", "Tamarind", "Byadgi chili", "Ghee", "Kara boondi"],
      allergens: ["Dairy", "Peanuts"],
      originStates: ["Karnataka"],
      originCities: ["Bengaluru", "Mysuru", "Hubballi", "Tumakuru"],
      imageUrl: "/images/dishes/bisi-bele-bath.jpg",
      estimatedPriceMin: 100,
      estimatedPriceMax: 135,
      isFeatured: false,
      prepComplexity: "LOW",
      aliases: ["Bisi Bele Huli Anna", "BBB", "Karnataka Sambar Rice"],
    },
    {
      slug: "akki-roti",
      canonicalName: "Akki Roti",
      cuisineSlug: "karnataka",
      description: "Hand-patted Old Mysore rice-flour flatbread studded with dill leaves, grated carrot, green chili, and crushed cumin, served with coconut chutney.",
      dietaryType: "VEG",
      typicalIngredients: ["Rice flour", "Dill leaves", "Onions", "Grated carrot", "Green chili", "Coconut chutney"],
      allergens: [],
      originStates: ["Karnataka"],
      originCities: ["Bengaluru", "Mysuru", "Hassan", "Mandya"],
      imageUrl: "/images/dishes/akki-roti.jpg",
      estimatedPriceMin: 85,
      estimatedPriceMax: 120,
      isFeatured: false,
      prepComplexity: "LOW",
      aliases: ["Akki Rotti", "Karnataka Rice Roti", "Rice Flatbread"],
    },
    {
      slug: "neer-dosa",
      canonicalName: "Neer Dosa",
      cuisineSlug: "karnataka",
      description: "Paper-thin coastal Mangalorean lacy rice crepes served with sweet jaggery-coconut dip and spicy red coconut chutney.",
      dietaryType: "VEG",
      typicalIngredients: ["Soaked raw rice", "Fresh coconut", "Jaggery", "Red chili"],
      allergens: [],
      originStates: ["Karnataka"],
      originCities: ["Mangaluru", "Udupi", "Manipal", "Bengaluru"],
      imageUrl: "/images/dishes/neer-dosa.jpg",
      estimatedPriceMin: 95,
      estimatedPriceMax: 135,
      isFeatured: false,
      prepComplexity: "LOW",
      aliases: ["Neer Dose", "Mangalore Neer Dosa", "Lacy Rice Crepe"],
    },
    // BIHAR
    {
      slug: "litti-chokha",
      canonicalName: "Litti Chokha",
      cuisineSlug: "bihari",
      description: "Char-roasted whole-wheat dough spheres stuffed with spiced roasted gram flour (sattu), brushed with ghee and served with smoky brinjal-tomato chokha.",
      dietaryType: "VEG",
      typicalIngredients: ["Whole wheat", "Roasted sattu", "Brinjal", "Tomato", "Mustard oil", "Ghee", "Pickle spice"],
      allergens: ["Gluten", "Dairy", "Mustard"],
      originStates: ["Bihar"],
      originCities: ["Patna", "Gaya", "Muzaffarpur", "Bhagalpur"],
      imageUrl: "/images/dishes/litti-chokha.jpg",
      estimatedPriceMin: 110,
      estimatedPriceMax: 145,
      isFeatured: true,
      prepComplexity: "MEDIUM",
      aliases: ["Bihari Litti", "Sattu Litti Chokha", "Litti"],
    },
  ];

  const dishMap = new Map<string, string>();
  for (const d of dishesSeed) {
    const cuisineId = cuisineMap.get(d.cuisineSlug)!;
    const dish = await prisma.dish.create({
      data: {
        slug: d.slug,
        canonicalName: d.canonicalName,
        cuisineId,
        description: d.description,
        dietaryType: d.dietaryType,
        typicalIngredients: JSON.stringify(d.typicalIngredients),
        allergens: JSON.stringify(d.allergens),
        originStates: JSON.stringify(d.originStates),
        originCities: JSON.stringify(d.originCities),
        imageUrl: d.imageUrl,
        estimatedPriceMin: d.estimatedPriceMin,
        estimatedPriceMax: d.estimatedPriceMax,
        isFeatured: d.isFeatured,
        prepComplexity: d.prepComplexity,
      },
    });
    dishMap.set(d.slug, dish.id);

    const seenAliases = new Set<string>();
    for (const alias of d.aliases) {
      const normalized = normalizeDishName(alias);
      if (!normalized || seenAliases.has(normalized)) continue;
      seenAliases.add(normalized);
      await prisma.dishAlias.create({
        data: { dishId: dish.id, alias, normalizedAlias: normalized },
      });
    }
  }

  // 4. Demo Users (primary personas + cohort of simulated student voters)
  const aditya = await prisma.user.create({
    data: {
      email: "aditya@demo.unlisted.in",
      name: "Aditya Baruah",
      role: "STUDENT",
      isDemo: true,
    },
  });

  const restaurantOwner = await prisma.user.create({
    data: {
      email: "partner@eastkitchen.demo",
      name: "Meenakshi & Team (East Coast Kitchen)",
      role: "RESTAURANT",
      isDemo: true,
    },
  });

  const opsLead = await prisma.user.create({
    data: {
      email: "ops@swiggy.demo",
      name: "Rohan Nair (Swiggy Marketplace Ops)",
      role: "OPERATIONS",
      isDemo: true,
    },
  });

  // Simulated student cohort (28 students for realistic unique confirmations & requests)
  const studentNames = [
    "Priya Kalita", "Ankit Das", "Sneha Bora", "Rahul Gogoi", "Neha Saikia",
    "Arjun Hazarika", "Rituparna Sarma", "Karan Deka", "Tanvi Choudhury", "Vikram Phukan",
    "Devika Nath", "Siddharth Baruah", "Pooja Mahanta", "Rohan Chetia", "Meera Dutta",
    "Abhinav Roy", "Kavya Menon", "Diya Nair", "Ishaan Chatterjee", "Riya Sen",
    "Saurabh Verma", "Ananya Iyer", "Karthik Raj", "Varun Kulkarni", "Shreya Rao",
    "Nikhil Sharma", "Aishwarya Pillai", "Manish Tiwari",
  ];

  const cohortUsers = [];
  for (let i = 0; i < studentNames.length; i++) {
    const u = await prisma.user.create({
      data: {
        email: `student${i + 1}@sim.unlisted.in`,
        name: `${studentNames[i]}`,
        role: "STUDENT",
        isDemo: true,
      },
    });
    cohortUsers.push(u);
  }

  // 5. Aditya's Student Profile (Explicit favourites: Masor Tenga, Khar, Til Pitha; budget ₹150)
  const adityaProfile = await prisma.studentProfile.create({
    data: {
      userId: aditya.id,
      campusId: chennaiCampus.id,
      hometownCity: "Guwahati",
      homeState: "Assam",
      dietaryType: "NON_VEG",
      allergies: JSON.stringify([]),
      budgetPerMeal: 150,
      preferredDays: JSON.stringify(["Saturday", "Sunday"]),
      preferredMealWindow: "Lunch (12:30 PM - 2:30 PM)",
      deliveryLocation: "Hostel Block C Gate, Adyar Campus",
      preferredCuisines: JSON.stringify(["assamese", "bengali"]),
      onboardingCompleted: true,
    },
  });

  for (const slug of ["masor-tenga", "khar", "til-pitha", "luchi-alur-dom", "kothu-parotta"]) {
    await prisma.foodPreference.create({
      data: {
        studentProfileId: adityaProfile.id,
        dishId: dishMap.get(slug)!,
        preferenceType: "FAVOURITE",
        source: "EXPLICIT",
      },
    });
  }

  // 6. Restaurants near Chennai campus (simulated Swiggy directory + partner kitchens)
  const eastCoastKitchen = await prisma.restaurant.create({
    data: {
      ownerUserId: restaurantOwner.id,
      slug: "east-coast-regional-kitchen",
      name: "East Coast Regional Kitchen",
      campusId: chennaiCampus.id,
      cuisineSpecialties: JSON.stringify(["Eastern Indian", "Bengali", "Assamese-style", "Homestyle Thalis"]),
      neighborhood: "Adyar, Chennai",
      latitude: 13.0082,
      longitude: 80.2441,
      rating: 4.5,
      avgDeliveryMinutes: 28,
      costForTwo: 340,
      kitchenCapacityPerBatch: 32,
      vegOnly: false,
      isPartner: true,
      isDemo: true,
      externalSwiggyId: "SIM-SWIGGY-4012",
    },
  });

  const malabarTiffin = await prisma.restaurant.create({
    data: {
      slug: "malabar-tiffin-house",
      name: "Malabar Tiffin House",
      campusId: chennaiCampus.id,
      cuisineSpecialties: JSON.stringify(["Kerala", "South Indian", "Coastal"]),
      neighborhood: "Guindy, Chennai",
      latitude: 13.0094,
      longitude: 80.2121,
      rating: 4.4,
      avgDeliveryMinutes: 26,
      costForTwo: 280,
      kitchenCapacityPerBatch: 40,
      vegOnly: false,
      isPartner: true,
      isDemo: true,
      externalSwiggyId: "SIM-SWIGGY-4028",
    },
  });

  const madrasSpice = await prisma.restaurant.create({
    data: {
      slug: "madras-spice-co",
      name: "Madras Spice Co.",
      campusId: chennaiCampus.id,
      cuisineSpecialties: JSON.stringify(["Tamil Nadu", "Chettinad", "Biryani"]),
      neighborhood: "Besant Nagar, Chennai",
      latitude: 13.0001,
      longitude: 80.2668,
      rating: 4.3,
      avgDeliveryMinutes: 30,
      costForTwo: 360,
      kitchenCapacityPerBatch: 45,
      vegOnly: false,
      isPartner: false,
      isDemo: true,
      externalSwiggyId: "SIM-SWIGGY-4041",
    },
  });

  const bengalBites = await prisma.restaurant.create({
    data: {
      slug: "kalighat-homestyle",
      name: "Kalighat Homestyle Kitchen",
      campusId: chennaiCampus.id,
      cuisineSpecialties: JSON.stringify(["Bengali", "North-East Friendly", "Fish Curries"]),
      neighborhood: "Velachery, Chennai",
      latitude: 12.9815,
      longitude: 80.2180,
      rating: 4.2,
      avgDeliveryMinutes: 35,
      costForTwo: 380,
      kitchenCapacityPerBatch: 30,
      vegOnly: false,
      isPartner: true,
      isDemo: true,
      externalSwiggyId: "SIM-SWIGGY-4075",
    },
  });

  // Restaurant Menu Items (what ALREADY exists on simulated Swiggy menus near Chennai campus)
  // Notice: Masor Tenga, Khar, Til Pitha, Assamese Duck Curry, Shorshe Ilish, Litti Chokha are NOT listed.
  // Luchi Alur Dom has a partial/uncertain item ("Poori Aloo Sabzi").
  // Kothu Parotta, Puttu Kadala, Paniyaram, Appam & Stew ARE available nearby.
  const menuItemsSeed = [
    { restaurantId: eastCoastKitchen.id, dishName: "Bengali Rohu Machher Jhol", price: 185, dietaryType: "NON_VEG", category: "Mains" },
    { restaurantId: eastCoastKitchen.id, dishName: "Cholar Dal with Rice", price: 125, dietaryType: "VEG", category: "Mains" },
    { restaurantId: eastCoastKitchen.id, dishName: "Aloo Posto Thali", price: 145, dietaryType: "VEG", category: "Thalis" },
    { restaurantId: eastCoastKitchen.id, dishName: "Chicken Kosha Bowl", price: 165, dietaryType: "NON_VEG", category: "Bowls" },
    { restaurantId: malabarTiffin.id, dishName: "Puttu and Kadala Curry", price: 125, dietaryType: "VEG", category: "Breakfast" },
    { restaurantId: malabarTiffin.id, dishName: "Appam and Stew", price: 135, dietaryType: "VEG", category: "Mains" },
    { restaurantId: malabarTiffin.id, dishName: "Kerala Fish Curry Rice", price: 175, dietaryType: "NON_VEG", category: "Mains" },
    { restaurantId: malabarTiffin.id, dishName: "Malabar Parotta & Kurma", price: 115, dietaryType: "VEG", category: "Combos" },
    { restaurantId: madrasSpice.id, dishName: "Kothu Parotta", price: 130, dietaryType: "EGGETARIAN", category: "Tiffin" },
    { restaurantId: madrasSpice.id, dishName: "Kuzhi Paniyaram", price: 95, dietaryType: "VEG", category: "Snacks" },
    { restaurantId: madrasSpice.id, dishName: "Kongunadu Pepper Chicken", price: 175, dietaryType: "NON_VEG", category: "Mains" },
    { restaurantId: madrasSpice.id, dishName: "Chettinad Chicken Biryani", price: 190, dietaryType: "NON_VEG", category: "Biryani" },
    { restaurantId: bengalBites.id, dishName: "Poori Aloo Dum Homestyle", price: 120, dietaryType: "VEG", category: "Combos" },
    { restaurantId: bengalBites.id, dishName: "Rui Fish Kalia", price: 195, dietaryType: "NON_VEG", category: "Mains" },
    { restaurantId: bengalBites.id, dishName: "Bisi Bele Bath", price: 115, dietaryType: "VEG", category: "Bowls" },
  ];

  for (const item of menuItemsSeed) {
    await prisma.restaurantMenuItem.create({
      data: {
        ...item,
        normalizedName: normalizeDishName(item.dishName),
        inStock: true,
        isSimulatedSwiggyData: true,
      },
    });
  }

  // 7. Pre-computed Menu Availability Checks (with honest simulation evidence)
  const scopeLabel = `${chennaiCampus.searchRadiusKm} km around ${chennaiCampus.name}`;
  const availabilitySeeds = [
    {
      slug: "masor-tenga",
      status: "UNAVAILABLE",
      matchedRestaurantId: null,
      matchedItemName: null,
      matchedPrice: null,
      confidenceScore: 0.92,
      queries: ["Masor Tenga", "Maasor Tenga", "Assamese Fish Curry"],
      reason: "No match across 3 normalized/alias queries and 4 checked restaurant menus inside the selected 4 km radius. Closest fish dish found: Bengali Rohu Machher Jhol (different regional preparation).",
      partial: [{ restaurantName: "East Coast Regional Kitchen", dishName: "Bengali Rohu Machher Jhol", price: 185, score: 0.42 }],
    },
    {
      slug: "khar",
      status: "UNAVAILABLE",
      matchedRestaurantId: null,
      matchedItemName: null,
      matchedPrice: null,
      confidenceScore: 0.9,
      queries: ["Khar", "Omitaa Khar", "Papaya Khar"],
      reason: "Zero menu items matching Assamese raw papaya khar across 4 local kitchens.",
      partial: [],
    },
    {
      slug: "til-pitha",
      status: "UNAVAILABLE",
      matchedRestaurantId: null,
      matchedItemName: null,
      matchedPrice: null,
      confidenceScore: 0.91,
      queries: ["Til Pitha", "Sesame Pitha", "Bihu Pitha"],
      reason: "No Assamese sesame-jaggery pitha found within 4 km of campus.",
      partial: [],
    },
    {
      slug: "assamese-duck-curry",
      status: "UNAVAILABLE",
      matchedRestaurantId: null,
      matchedItemName: null,
      matchedPrice: null,
      confidenceScore: 0.91,
      queries: ["Assamese-style Duck Curry", "Hahor Mankho"],
      reason: "No duck curry offerings found in checked Chennai campus kitchens.",
      partial: [],
    },
    {
      slug: "luchi-alur-dom",
      status: "UNCERTAIN",
      matchedRestaurantId: null,
      matchedItemName: null,
      matchedPrice: null,
      confidenceScore: 0.64,
      queries: ["Luchi and Alur Dom", "Luchi Aloo Dum"],
      reason: "Possible partial match: 'Poori Aloo Dum Homestyle' at Kalighat Homestyle Kitchen (₹120, similarity 64%). Needs confirmation whether maida luchi is served.",
      partial: [{ restaurantName: "Kalighat Homestyle Kitchen", dishName: "Poori Aloo Dum Homestyle", price: 120, score: 0.64 }],
    },
    {
      slug: "shorshe-ilish",
      status: "UNAVAILABLE",
      matchedRestaurantId: null,
      matchedItemName: null,
      matchedPrice: null,
      confidenceScore: 0.89,
      queries: ["Shorshe Ilish", "Mustard Hilsa"],
      reason: "Hilsa fish curry not listed on local menus inside 4 km campus radius.",
      partial: [],
    },
    {
      slug: "litti-chokha",
      status: "UNAVAILABLE",
      matchedRestaurantId: null,
      matchedItemName: null,
      matchedPrice: null,
      confidenceScore: 0.91,
      queries: ["Litti Chokha", "Sattu Litti"],
      reason: "No Bihari Litti Chokha found in checked Chennai campus kitchens.",
      partial: [],
    },
    {
      slug: "kothu-parotta",
      status: "AVAILABLE",
      matchedRestaurantId: madrasSpice.id,
      matchedItemName: "Kothu Parotta",
      matchedPrice: 130,
      confidenceScore: 1.0,
      queries: ["Kothu Parotta"],
      reason: "Exact match found ('Kothu Parotta' at Madras Spice Co., ₹130).",
      partial: [],
    },
    {
      slug: "puttu-kadala-curry",
      status: "AVAILABLE",
      matchedRestaurantId: malabarTiffin.id,
      matchedItemName: "Puttu and Kadala Curry",
      matchedPrice: 125,
      confidenceScore: 1.0,
      queries: ["Puttu and Kadala Curry"],
      reason: "Exact match found ('Puttu and Kadala Curry' at Malabar Tiffin House, ₹125).",
      partial: [],
    },
    {
      slug: "appam-and-stew",
      status: "AVAILABLE",
      matchedRestaurantId: malabarTiffin.id,
      matchedItemName: "Appam and Stew",
      matchedPrice: 135,
      confidenceScore: 1.0,
      queries: ["Appam and Stew"],
      reason: "Exact match found ('Appam and Stew' at Malabar Tiffin House, ₹135).",
      partial: [],
    },
    {
      slug: "paniyaram",
      status: "AVAILABLE",
      matchedRestaurantId: madrasSpice.id,
      matchedItemName: "Kuzhi Paniyaram",
      matchedPrice: 95,
      confidenceScore: 0.94,
      queries: ["Paniyaram", "Kuzhi Paniyaram"],
      reason: "Alias match found ('Kuzhi Paniyaram' at Madras Spice Co., ₹95).",
      partial: [],
    },
    {
      slug: "cholar-dal",
      status: "AVAILABLE",
      matchedRestaurantId: eastCoastKitchen.id,
      matchedItemName: "Cholar Dal with Rice",
      matchedPrice: 125,
      confidenceScore: 0.9,
      queries: ["Cholar Dal"],
      reason: "Match found ('Cholar Dal with Rice' at East Coast Regional Kitchen, ₹125).",
      partial: [],
    },
    {
      slug: "bisi-bele-bath",
      status: "AVAILABLE",
      matchedRestaurantId: bengalBites.id,
      matchedItemName: "Bisi Bele Bath",
      matchedPrice: 115,
      confidenceScore: 1.0,
      queries: ["Bisi Bele Bath"],
      reason: "Exact match found ('Bisi Bele Bath' at Kalighat Homestyle Kitchen, ₹115).",
      partial: [],
    },
  ];

  for (const a of availabilitySeeds) {
    await prisma.menuAvailabilityCheck.create({
      data: {
        dishId: dishMap.get(a.slug)!,
        campusId: chennaiCampus.id,
        searchQuery: a.queries[0],
        status: a.status,
        matchedRestaurantId: a.matchedRestaurantId,
        matchedItemName: a.matchedItemName,
        matchedPrice: a.matchedPrice,
        confidenceScore: a.confidenceScore,
        evidenceJson: JSON.stringify({
          queriesExecuted: a.queries,
          restaurantsChecked: 4,
          totalMenuItemsInspected: menuItemsSeed.length,
          reason: a.reason,
          partialMatches: a.partial,
          sourceMode: "SIMULATION",
        }),
        searchScopeLabel: scopeLabel,
        sourceMode: "SIMULATION",
      },
    });
  }

  // 8. HERO CAMPAIGN: Masor Tenga — 16 confirmed orders, break-even at 20, profit −₹120 (Production LOCKED!)
  const sundayDate = nextSundayIso();
  const masorCampaign = await prisma.demandCampaign.create({
    data: {
      slug: "masor-tenga-chennai-sunday",
      dishId: dishMap.get("masor-tenga")!,
      campusId: chennaiCampus.id,
      title: "Sunday Masor Tenga Batch — Adyar Campus",
      status: "CONFIRMATION_OPEN",
      targetWindowDate: sundayDate,
      targetWindowLabel: "Sunday Lunch · 12:30 PM – 2:30 PM",
      minCompatibleBudget: 140,
      maxCompatibleBudget: 165,
      dietaryRequirement: "NON_VEG",
      predictedInterestCount: 41, // Derived from preference profiles — NEVER counts toward batch threshold
      explicitRequestCount: 24,
      confirmedOrderCount: 16,
      isSimulated: true,
      scenarioTag: "HERO",
    },
  });

  const masorQuote = await prisma.restaurantQuotation.create({
    data: {
      campaignId: masorCampaign.id,
      restaurantId: eastCoastKitchen.id,
      sellingPrice: 149,
      variableCost: 119,
      setupCost: 600,
      contributionPerMeal: 30,
      minOrderQuantity: 20,
      maxBatchCapacity: 32,
      prepTimeMinutes: 95,
      ingredients: JSON.stringify(["Rohu fish", "Tomatoes", "Lime/ou tenga", "Mustard oil", "Fenugreek", "Steamed rice"]),
      allergenDeclaration: JSON.stringify(["Fish", "Mustard"]),
      deliveryWindowLabel: "Sunday Lunch · 12:30 PM – 2:30 PM",
      deliveryDate: sundayDate,
      expiresAt: futureDateTime(48),
      status: "ACTIVE",
    },
  });

  // Explicit requests (24 students total: 16 already confirmed by cohortUsers[0..15], 7 awaiting confirmation incl. Aditya!)
  const adityaMasorRequest = await prisma.dishRequest.create({
    data: {
      campaignId: masorCampaign.id,
      userId: aditya.id,
      dishId: dishMap.get("masor-tenga")!,
      campusId: chennaiCampus.id,
      quantity: 1,
      maxPrice: 150,
      preferredDate: sundayDate,
      preferredWindow: "Lunch (12:30 PM - 2:30 PM)",
      dietaryRequirement: "NON_VEG",
      prepNotes: "Mild tangy broth with steamed white rice, extra lemon slice if possible.",
      status: "ACTIVE",
      isSimulated: false,
    },
  });
  void adityaMasorRequest;

  for (let i = 0; i < 16; i++) {
    const req = await prisma.dishRequest.create({
      data: {
        campaignId: masorCampaign.id,
        userId: cohortUsers[i].id,
        dishId: dishMap.get("masor-tenga")!,
        campusId: chennaiCampus.id,
        quantity: 1,
        maxPrice: 150 + (i % 3) * 5,
        preferredDate: sundayDate,
        preferredWindow: "Lunch (12:30 PM - 2:30 PM)",
        dietaryRequirement: "NON_VEG",
        status: "CONFIRMED",
        isSimulated: true,
      },
    });
    await prisma.orderConfirmation.create({
      data: {
        campaignId: masorCampaign.id,
        quotationId: masorQuote.id,
        userId: cohortUsers[i].id,
        requestId: req.id,
        quantity: 1,
        unitPrice: 149,
        totalPrice: 149,
        maxBudgetAtConfirmation: 150 + (i % 3) * 5,
        status: "CONFIRMED",
        isSimulated: true,
        isRepeatPurchase: i < 6,
      },
    });
  }

  for (let i = 16; i < 23; i++) {
    await prisma.dishRequest.create({
      data: {
        campaignId: masorCampaign.id,
        userId: cohortUsers[i].id,
        dishId: dishMap.get("masor-tenga")!,
        campusId: chennaiCampus.id,
        quantity: 1,
        maxPrice: 150,
        preferredDate: sundayDate,
        preferredWindow: "Lunch (12:30 PM - 2:30 PM)",
        dietaryRequirement: "NON_VEG",
        status: "ACTIVE",
        isSimulated: true,
      },
    });
  }

  // 9. Historical completed batches for Masor Tenga (2 completed batches already — so after the 3rd hero batch completes, it unlocks Permanent Menu Eligibility!)
  for (let bIdx = 1; bIdx <= 2; bIdx++) {
    const pastDate = futureIsoDate(-14 * bIdx);
    const qty = bIdx === 1 ? 22 : 24;
    const econ = calculateBatchEconomics({
      sellingPrice: 149,
      variableCost: 119,
      setupCost: 600,
      confirmedQuantity: qty,
    });

    const histCampaign = await prisma.demandCampaign.create({
      data: {
        slug: `masor-tenga-hist-batch-${bIdx}`,
        dishId: dishMap.get("masor-tenga")!,
        campusId: chennaiCampus.id,
        title: `Masor Tenga Pilot Batch #${3 - bIdx} (Historical Sim)`,
        status: "REVIEWED",
        targetWindowDate: pastDate,
        targetWindowLabel: "Sunday Lunch · 12:30 PM – 2:30 PM",
        minCompatibleBudget: 145,
        maxCompatibleBudget: 165,
        dietaryRequirement: "NON_VEG",
        predictedInterestCount: 34,
        explicitRequestCount: qty + 5,
        confirmedOrderCount: qty,
        isSimulated: true,
        scenarioTag: "HISTORICAL",
      },
    });

    const histQuote = await prisma.restaurantQuotation.create({
      data: {
        campaignId: histCampaign.id,
        restaurantId: eastCoastKitchen.id,
        sellingPrice: 149,
        variableCost: 119,
        setupCost: 600,
        contributionPerMeal: 30,
        minOrderQuantity: 20,
        maxBatchCapacity: 30,
        prepTimeMinutes: 95,
        ingredients: JSON.stringify(["Rohu fish", "Tomatoes", "Lime", "Mustard oil", "Rice"]),
        allergenDeclaration: JSON.stringify(["Fish", "Mustard"]),
        deliveryWindowLabel: "Sunday Lunch · 12:30 PM – 2:30 PM",
        deliveryDate: pastDate,
        expiresAt: new Date(Date.now() - bIdx * 86400000 * 7),
        status: "ACCEPTED",
      },
    });

    const histBatch = await prisma.productionBatch.create({
      data: {
        campaignId: histCampaign.id,
        quotationId: histQuote.id,
        restaurantId: eastCoastKitchen.id,
        batchNumber: 3 - bIdx,
        confirmedQuantity: qty,
        sellingPrice: 149,
        variableCost: 119,
        setupCost: 600,
        grossFoodSales: econ.grossFoodSales,
        totalVariableCost: econ.totalVariableCost,
        netBatchProfit: econ.batchProfit,
        status: "FULFILLED",
        startedAt: new Date(Date.now() - bIdx * 86400000 * 14),
        fulfilledAt: new Date(Date.now() - bIdx * 86400000 * 14 + 3600000 * 3),
        isSimulated: true,
      },
    });

    await prisma.fulfilmentEvent.createMany({
      data: [
        {
          batchId: histBatch.id,
          status: "ACCEPTED",
          note: `Batch confirmed at ${qty} meals (₹${econ.batchProfit} net profit).`,
          actorRole: "RESTAURANT",
          actorName: "East Coast Regional Kitchen",
        },
        {
          batchId: histBatch.id,
          status: "FULFILLED",
          note: "All meals delivered to Hostel Block gates on schedule.",
          actorRole: "RESTAURANT",
          actorName: "East Coast Regional Kitchen",
        },
      ],
    });

    for (let u = 0; u < 10; u++) {
      await prisma.orderConfirmation.create({
        data: {
          campaignId: histCampaign.id,
          quotationId: histQuote.id,
          userId: cohortUsers[u].id,
          quantity: 1,
          unitPrice: 149,
          totalPrice: 149,
          maxBudgetAtConfirmation: 155,
          status: "FULFILLED",
          isSimulated: true,
          isRepeatPurchase: bIdx === 1 && u < 5,
        },
      });
    }

    for (let f = 0; f < 5; f++) {
      await prisma.customerFeedback.create({
        data: {
          campaignId: histCampaign.id,
          batchId: histBatch.id,
          userId: cohortUsers[f].id,
          rating: f === 2 ? 4 : 5,
          wouldOrderAgain: true,
          comment:
            f === 0
              ? "Tastes genuinely like Sunday lunch back home in Guwahati."
              : f === 1
              ? "Right tanginess, fresh fish, well packed for hostel drop."
              : "Would happily order this every fortnight at ₹149.",
          pricePerception: f === 3 ? "GREAT_VALUE" : "FAIR",
          isSimulated: true,
        },
      });
    }
  }

  // Initial MenuRecommendation for Masor Tenga (2 of 3 batches done -> NOT_READY yet!)
  const initMasorEval = evaluateMenuEligibility(
    {
      completedBatches: 2,
      totalBatchesAttempted: 2,
      totalConfirmedOrders: 46,
      totalRequests: 56,
      cumulativeProfit: 180,
      avgContributionPerMeal: 30,
      avgRating: 4.8,
      fulfilmentRate: 1.0,
      repeatPurchaseRate: 0.25,
      priceAcceptanceRate: 1.0,
    },
    MENU_GRADUATION_THRESHOLDS
  );

  await prisma.menuRecommendation.create({
    data: {
      dishId: dishMap.get("masor-tenga")!,
      restaurantId: eastCoastKitchen.id,
      campusId: chennaiCampus.id,
      completedBatches: 2,
      totalConfirmedOrders: 46,
      totalRequests: 56,
      requestConversionRate: initMasorEval.requestConversionRate,
      cumulativeProfit: 180,
      avgContributionPerMeal: 30,
      avgRating: 4.8,
      fulfilmentRate: 1.0,
      repeatPurchaseRate: 0.25,
      priceAcceptanceRate: 1.0,
      meetsAllThresholds: initMasorEval.meetsAllThresholds,
      thresholdSnapshotJson: JSON.stringify(initMasorEval.checks),
      status: initMasorEval.recommendedStatus,
      isSimulated: true,
    },
  });

  // 10. Second active campaign: Khar (DEMAND_COLLECTED — ready for Restaurant to submit a brand-new quote!)
  const kharCampaign = await prisma.demandCampaign.create({
    data: {
      slug: "khar-chennai-next-week",
      dishId: dishMap.get("khar")!,
      campusId: chennaiCampus.id,
      title: "Assamese Raw Papaya Khar — Adyar Campus",
      status: "DEMAND_COLLECTED",
      targetWindowDate: futureIsoDate(10),
      targetWindowLabel: "Saturday Lunch · 12:30 PM – 2:30 PM",
      minCompatibleBudget: 120,
      maxCompatibleBudget: 150,
      dietaryRequirement: "VEG",
      predictedInterestCount: 27,
      explicitRequestCount: 18,
      confirmedOrderCount: 0,
      isSimulated: true,
      scenarioTag: "STANDARD",
    },
  });

  for (let i = 0; i < 6; i++) {
    await prisma.dishRequest.create({
      data: {
        campaignId: kharCampaign.id,
        userId: cohortUsers[i + 10].id,
        dishId: dishMap.get("khar")!,
        campusId: chennaiCampus.id,
        quantity: 3,
        maxPrice: 135,
        preferredDate: futureIsoDate(10),
        preferredWindow: "Lunch (12:30 PM - 2:30 PM)",
        dietaryRequirement: "VEG",
        status: "ACTIVE",
        isSimulated: true,
      },
    });
  }

  // 11. Third active campaign: Til Pitha (REQUESTED — early demand)
  const tilCampaign = await prisma.demandCampaign.create({
    data: {
      slug: "til-pitha-chennai-evening",
      dishId: dishMap.get("til-pitha")!,
      campusId: chennaiCampus.id,
      title: "Evening Til Pitha Box — Adyar Campus",
      status: "REQUESTED",
      targetWindowDate: futureIsoDate(12),
      targetWindowLabel: "Evening Tiffin · 5:00 PM – 7:00 PM",
      minCompatibleBudget: 100,
      maxCompatibleBudget: 130,
      dietaryRequirement: "VEG",
      predictedInterestCount: 22,
      explicitRequestCount: 9,
      confirmedOrderCount: 0,
      isSimulated: true,
      scenarioTag: "STANDARD",
    },
  });

  for (let i = 0; i < 3; i++) {
    await prisma.dishRequest.create({
      data: {
        campaignId: tilCampaign.id,
        userId: cohortUsers[i + 18].id,
        dishId: dishMap.get("til-pitha")!,
        campusId: chennaiCampus.id,
        quantity: 2,
        maxPrice: 120,
        preferredDate: futureIsoDate(12),
        preferredWindow: "Evening Tiffin (5:00 PM - 7:00 PM)",
        dietaryRequirement: "VEG",
        status: "ACTIVE",
        isSimulated: true,
      },
    });
  }

  // 12. Failure Scenario Campaign: Assamese Duck Curry (INSUFFICIENT_DEMAND)
  const duckCampaign = await prisma.demandCampaign.create({
    data: {
      slug: "duck-curry-insufficient-demo",
      dishId: dishMap.get("assamese-duck-curry")!,
      campusId: chennaiCampus.id,
      title: "Assamese Duck Curry — Insufficient Demand Case",
      status: "INSUFFICIENT_DEMAND",
      targetWindowDate: futureIsoDate(-3),
      targetWindowLabel: "Sunday Dinner · 7:30 PM – 9:30 PM",
      minCompatibleBudget: 210,
      maxCompatibleBudget: 260,
      dietaryRequirement: "NON_VEG",
      predictedInterestCount: 19,
      explicitRequestCount: 11,
      confirmedOrderCount: 8,
      isSimulated: true,
      scenarioTag: "INSUFFICIENT_DEMO",
      failureReason: "Reached only 8 of 18 minimum confirmed meals before deadline.",
      failureExplanation:
        "Higher ingredient setup cost (₹1,080) required 18 confirmations at ₹239. Because only 8 students confirmed before expiry, production stayed locked and zero simulated charges were made. Students were offered re-pooling into a larger festive window.",
    },
  });

  await prisma.restaurantQuotation.create({
    data: {
      campaignId: duckCampaign.id,
      restaurantId: bengalBites.id,
      sellingPrice: 239,
      variableCost: 179,
      setupCost: 1080,
      contributionPerMeal: 60,
      minOrderQuantity: 18,
      maxBatchCapacity: 26,
      prepTimeMinutes: 140,
      ingredients: JSON.stringify(["Duck", "Ash gourd", "Black pepper", "Whole spices"]),
      allergenDeclaration: JSON.stringify(["Mustard"]),
      deliveryWindowLabel: "Sunday Dinner · 7:30 PM – 9:30 PM",
      deliveryDate: futureIsoDate(-3),
      expiresAt: new Date(Date.now() - 86400000 * 3),
      status: "EXPIRED",
    },
  });

  // 13. Already-graduated example: Litti Chokha (3 completed batches, approved candidate for permanent menu!)
  const littiCampaign = await prisma.demandCampaign.create({
    data: {
      slug: "litti-chokha-menu-ready",
      dishId: dishMap.get("litti-chokha")!,
      campusId: chennaiCampus.id,
      title: "Litti Chokha — 3rd Completed Batch",
      status: "MENU_ELIGIBLE",
      targetWindowDate: futureIsoDate(-5),
      targetWindowLabel: "Saturday Dinner · 7:30 PM – 9:30 PM",
      minCompatibleBudget: 120,
      maxCompatibleBudget: 145,
      dietaryRequirement: "VEG",
      predictedInterestCount: 52,
      explicitRequestCount: 31,
      confirmedOrderCount: 28,
      isSimulated: true,
      scenarioTag: "HISTORICAL",
    },
  });

  const littiQuote = await prisma.restaurantQuotation.create({
    data: {
      campaignId: littiCampaign.id,
      restaurantId: bengalBites.id,
      sellingPrice: 129,
      variableCost: 94,
      setupCost: 490,
      contributionPerMeal: 35,
      minOrderQuantity: 14,
      maxBatchCapacity: 30,
      prepTimeMinutes: 80,
      ingredients: JSON.stringify(["Wheat", "Sattu", "Brinjal", "Tomato", "Ghee"]),
      allergenDeclaration: JSON.stringify(["Gluten", "Dairy", "Mustard"]),
      deliveryWindowLabel: "Saturday Dinner · 7:30 PM – 9:30 PM",
      deliveryDate: futureIsoDate(-5),
      expiresAt: new Date(Date.now() - 86400000 * 5),
      status: "ACCEPTED",
    },
  });

  await prisma.productionBatch.create({
    data: {
      campaignId: littiCampaign.id,
      quotationId: littiQuote.id,
      restaurantId: bengalBites.id,
      batchNumber: 3,
      confirmedQuantity: 28,
      sellingPrice: 129,
      variableCost: 94,
      setupCost: 490,
      grossFoodSales: 28 * 129,
      totalVariableCost: 28 * 94,
      netBatchProfit: 28 * 35 - 490,
      status: "FULFILLED",
      fulfilledAt: new Date(Date.now() - 86400000 * 5),
      isSimulated: true,
    },
  });

  const littiEval = evaluateMenuEligibility(
    {
      completedBatches: 3,
      totalBatchesAttempted: 3,
      totalConfirmedOrders: 76,
      totalRequests: 94,
      cumulativeProfit: 1120,
      avgContributionPerMeal: 35,
      avgRating: 4.7,
      fulfilmentRate: 1.0,
      repeatPurchaseRate: 0.36,
      priceAcceptanceRate: 0.94,
    },
    MENU_GRADUATION_THRESHOLDS
  );

  await prisma.menuRecommendation.create({
    data: {
      dishId: dishMap.get("litti-chokha")!,
      restaurantId: bengalBites.id,
      campusId: chennaiCampus.id,
      completedBatches: 3,
      totalConfirmedOrders: 76,
      totalRequests: 94,
      requestConversionRate: littiEval.requestConversionRate,
      cumulativeProfit: 1120,
      avgContributionPerMeal: 35,
      avgRating: 4.7,
      fulfilmentRate: 1.0,
      repeatPurchaseRate: 0.36,
      priceAcceptanceRate: 0.94,
      meetsAllThresholds: littiEval.meetsAllThresholds,
      thresholdSnapshotJson: JSON.stringify(littiEval.checks),
      status: "PENDING_REVIEW",
      isSimulated: true,
    },
  });

  // 14. Seed initial unmet search logs & MCP execution records so Ops Dashboard is meaningful immediately
  await prisma.unmetSearchLog.createMany({
    data: [
      { userId: aditya.id, campusId: chennaiCampus.id, query: "Masor Tenga", normalizedQuery: "masor tenga", matchedDishId: dishMap.get("masor-tenga")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
      { userId: cohortUsers[0].id, campusId: chennaiCampus.id, query: "Maasor Tenga", normalizedQuery: "maasor tenga", matchedDishId: dishMap.get("masor-tenga")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
      { userId: cohortUsers[1].id, campusId: chennaiCampus.id, query: "Assamese Fish Curry", normalizedQuery: "assamese fish", matchedDishId: dishMap.get("masor-tenga")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
      { userId: cohortUsers[2].id, campusId: chennaiCampus.id, query: "Omitaa Khar", normalizedQuery: "omitaa khar", matchedDishId: dishMap.get("khar")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
      { userId: cohortUsers[3].id, campusId: chennaiCampus.id, query: "Til Pitha", normalizedQuery: "til pitha", matchedDishId: dishMap.get("til-pitha")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
      { userId: cohortUsers[4].id, campusId: chennaiCampus.id, query: "Shorshe Ilish", normalizedQuery: "shorshe ilish", matchedDishId: dishMap.get("shorshe-ilish")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
      { userId: cohortUsers[5].id, campusId: chennaiCampus.id, query: "Luchi Alur Dom", normalizedQuery: "luchi alur dom", matchedDishId: dishMap.get("luchi-alur-dom")!, classification: "UNCERTAIN", sourceMode: "SIMULATION" },
      { userId: cohortUsers[6].id, campusId: chennaiCampus.id, query: "Litti Chokha", normalizedQuery: "litti chokha", matchedDishId: dishMap.get("litti-chokha")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
      { userId: cohortUsers[7].id, campusId: chennaiCampus.id, query: "Duck curry", normalizedQuery: "duck", matchedDishId: dishMap.get("assamese-duck-curry")!, classification: "UNAVAILABLE", sourceMode: "SIMULATION" },
    ],
  });

  await prisma.mcpExecutionRecord.createMany({
    data: [
      {
        toolName: "search_restaurants",
        endpoint: "https://mcp.swiggy.com/food",
        mode: "SIMULATION",
        sanitizedParamsJson: JSON.stringify({ latitude: 13.0067, longitude: 80.2206 }),
        responseStatus: "SUCCESS",
        durationMs: 18,
        outcomeSummary: "Simulated search_restaurants returned 4 nearby kitchens within 4 km campus radius.",
        resultCount: 4,
        campusId: chennaiCampus.id,
      },
      {
        toolName: "search_menu",
        endpoint: "https://mcp.swiggy.com/food",
        mode: "SIMULATION",
        sanitizedParamsJson: JSON.stringify({ query: "Masor Tenga", latitude: 13.0067, longitude: 80.2206 }),
        responseStatus: "SUCCESS",
        durationMs: 21,
        outcomeSummary: 'Simulated search_menu("Masor Tenga") returned 0 matching items in campus radius.',
        resultCount: 0,
        dishId: dishMap.get("masor-tenga")!,
        campusId: chennaiCampus.id,
      },
      {
        toolName: "search_menu",
        endpoint: "https://mcp.swiggy.com/food",
        mode: "SIMULATION",
        sanitizedParamsJson: JSON.stringify({ query: "Assamese Fish Curry", latitude: 13.0067, longitude: 80.2206 }),
        responseStatus: "SUCCESS",
        durationMs: 16,
        outcomeSummary: 'Alias check "Assamese Fish Curry" returned 0 exact matches (1 unrelated Bengali fish curry).',
        resultCount: 0,
        dishId: dishMap.get("masor-tenga")!,
        campusId: chennaiCampus.id,
      },
    ],
  });

  console.log("Seed complete!", {
    campuses: 2,
    cuisines: cuisinesData.length,
    dishes: dishesSeed.length,
    demoUsers: { aditya: aditya.id, partner: restaurantOwner.id, ops: opsLead.id },
    heroCampaign: masorCampaign.id,
    bengaluruCampus: bengaluruCampus.id,
  });
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error("Seed failed:", err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
