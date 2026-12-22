export interface IndianStateEntry {
  state: string;
  region: string;
  cities: string[];
  suggestedCuisineSlugs: string[];
}

export const INDIAN_STATES: IndianStateEntry[] = [
  {
    state: "Assam",
    region: "North-East India",
    cities: ["Guwahati", "Dibrugarh", "Silchar", "Jorhat", "Tezpur", "Nagaon"],
    suggestedCuisineSlugs: ["assamese"],
  },
  {
    state: "West Bengal",
    region: "East India",
    cities: ["Kolkata", "Howrah", "Durgapur", "Siliguri", "Asansol", "Kharagpur"],
    suggestedCuisineSlugs: ["bengali"],
  },
  {
    state: "Kerala",
    region: "South India",
    cities: ["Kochi", "Thiruvananthapuram", "Kozhikode", "Thrissur", "Kottayam", "Kannur"],
    suggestedCuisineSlugs: ["kerala"],
  },
  {
    state: "Tamil Nadu",
    region: "South India",
    cities: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Vellore"],
    suggestedCuisineSlugs: ["tamil-nadu"],
  },
  {
    state: "Karnataka",
    region: "South India",
    cities: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi", "Udupi", "Manipal"],
    suggestedCuisineSlugs: ["karnataka"],
  },
  {
    state: "Bihar",
    region: "East India",
    cities: ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur", "Darbhanga"],
    suggestedCuisineSlugs: ["bihari"],
  },
  {
    state: "Rajasthan",
    region: "North-West India",
    cities: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner"],
    suggestedCuisineSlugs: ["rajasthani"],
  },
  {
    state: "Maharashtra",
    region: "West India",
    cities: ["Mumbai", "Pune", "Nagpur", "Nashik", "Kolhapur", "Aurangabad"],
    suggestedCuisineSlugs: ["maharashtrian"],
  },
  {
    state: "Odisha",
    region: "East India",
    cities: ["Bhubaneswar", "Cuttack", "Rourkela", "Puri", "Sambalpur"],
    suggestedCuisineSlugs: ["bengali", "assamese"],
  },
  {
    state: "Meghalaya",
    region: "North-East India",
    cities: ["Shillong", "Tura", "Jowai"],
    suggestedCuisineSlugs: ["assamese"],
  },
  {
    state: "Tripura",
    region: "North-East India",
    cities: ["Agartala", "Udaipur", "Dharmanagar"],
    suggestedCuisineSlugs: ["bengali", "assamese"],
  },
  {
    state: "Andhra Pradesh",
    region: "South India",
    cities: ["Visakhapatnam", "Vijayawada", "Guntur", "Tirupati", "Kakinada"],
    suggestedCuisineSlugs: ["karnataka", "tamil-nadu"],
  },
  {
    state: "Telangana",
    region: "South India",
    cities: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar"],
    suggestedCuisineSlugs: ["karnataka", "tamil-nadu"],
  },
  {
    state: "Gujarat",
    region: "West India",
    cities: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar"],
    suggestedCuisineSlugs: ["rajasthani", "maharashtrian"],
  },
  {
    state: "Uttar Pradesh",
    region: "North India",
    cities: ["Lucknow", "Kanpur", "Varanasi", "Prayagraj", "Noida", "Agra"],
    suggestedCuisineSlugs: ["bihari", "rajasthani"],
  },
  {
    state: "Delhi NCR",
    region: "North India",
    cities: ["New Delhi", "Gurugram", "Noida", "Faridabad", "Ghaziabad"],
    suggestedCuisineSlugs: ["rajasthani", "bihari"],
  },
  {
    state: "Punjab",
    region: "North India",
    cities: ["Chandigarh", "Ludhiana", "Amritsar", "Jalandhar", "Patiala"],
    suggestedCuisineSlugs: ["rajasthani"],
  },
  {
    state: "Madhya Pradesh",
    region: "Central India",
    cities: ["Bhopal", "Indore", "Jabalpur", "Gwalior", "Ujjain"],
    suggestedCuisineSlugs: ["rajasthani", "maharashtrian"],
  },
];

export const ORDERING_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const MEAL_WINDOWS = [
  "Breakfast (8:00 AM - 10:00 AM)",
  "Lunch (12:30 PM - 2:30 PM)",
  "Evening Tiffin (5:00 PM - 7:00 PM)",
  "Dinner (7:30 PM - 9:30 PM)",
];

export const COMMON_ALLERGENS = [
  "Fish",
  "Shellfish",
  "Sesame",
  "Mustard",
  "Peanuts",
  "Tree Nuts",
  "Dairy",
  "Gluten",
  "Soy",
  "Eggs",
];

export function findStateEntry(stateName: string): IndianStateEntry | undefined {
  return INDIAN_STATES.find(
    (entry) => entry.state.toLowerCase() === stateName.trim().toLowerCase()
  );
}
