/* i18n.js — Authentic localization loader derived from lang_en.raw & lang_fr.raw
 * (plus Indonesian 'id' translations). Exposes window.RC_I18N with localStorage
 * persistence ('rc.lang.v1') and 'rc-lang-change' event dispatch.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'rc.lang.v1';
  const LANGS = ['en', 'fr', 'id'];

  // Strip Flash HTML <FONT COLOR="..."> / <b> tags and decode literal \n escapes
  function cleanRawText(raw) {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1')
      .replace(/<\/?FONT[^>]*>/gi, '')
      .replace(/<\/?b>/gi, '')
      .replace(/\\n/g, '\n')
      .trim();
  }

  // Parse authentic Restaurant City lang_*.raw XML (<text id="...">...</text>)
  function parseRawXml(xmlText) {
    const out = {};
    if (typeof xmlText !== 'string' || !xmlText) return out;
    const re = /<text\s+id="([^"]+)">([\s\S]*?)<\/text>/g;
    let m;
    while ((m = re.exec(xmlText)) !== null) {
      const id = m[1];
      const val = cleanRawText(m[2].trim());
      if (id && id !== 'ProfessorName' && id !== 'Intro1') {
        out[id] = val;
      }
    }
    return out;
  }

  // Core dictionary parsed from remake/data/gamedata/lang_en.raw, lang_fr.raw,
  // perk.raw, and challenge.raw, with complete FR & ID translations.
  const DICT = {
    en: {
      // Language & System
      LangaugeSelect: 'Language select:',
      LanguageSelect: 'Language select:',
      Lang_en: 'English',
      Lang_fr: 'Français',
      Lang_id: 'Bahasa Indonesia',
      Lang_de: 'Deutsch',
      Lang_it: 'Italiano',
      Lang_es: 'Español',
      Yes: 'Yes',
      No: 'No',
      PleaseWait: 'Please Wait',
      Edit: 'Edit',
      Uploading: 'Uploading...',
      DoYouWantToSaveAndQuit: 'Do you want to save and quit?',
      GameSaved: 'The Game has been saved.',
      ToolTipSoundFX: 'Toggle sound FX',
      ToolTipMusic: 'Toggle music',
      ToolTipQuality: 'Toggle quality',
      ToolTipSaveGame: 'Save game',
      ToolTipFullScreen: 'Toggle fullscreen',

      // Buttons
      ButtonContinueText: 'Continue',
      ButtonShareText: 'Share',
      ButtonCancelText: 'Cancel',
      ButtonSkipText: 'Skip',
      ButtonOkayText: 'Okay',
      ButtonLevelUpText: 'Level Up',
      ButtonLearnText: 'LEARN',
      ShareFeed: 'Share',
      PlayGame: 'Play Game',
      ClickToPlay: 'Click to play!',
      IDidIt: 'I did it',
      RemindMeLater: 'Remind me later',

      // Menus, Navigation & Tooltips
      ToolTipShop: 'Shop',
      ToolTipCashShop: 'Playfish Cash Shop',
      ToolTipYourItems: 'Your items',
      ToolTipGiftFriend: 'Gift Friend',
      ToolTipSellAnItem: 'Sell an Item',
      ToolTipNewThisWeek: 'New this week',
      ToolTipStreet: 'Street',
      ToolTipMyRestaurant: 'My Restaurant',
      ToolTipBackToMyStreet: 'Back To My Street',
      ToolTipBackToRestaurant: 'Back to Restaurant',
      ToolTipGoToRandomStreet: 'Go To Random Street',
      ToolTipGourmetStreet: 'Go To Gourmet Street',
      ToolTipJoinGourmetClub: 'Join Gourmet Club',
      ToolTipDecorateTheBuilding: 'Decorate The Building',
      ToolTipDressYourself: 'Dress Yourself',
      ToolTipRedecorate: 'Redecorate',
      ToolTipRestaurantMenu: 'Menu',
      ToolTipChangeMenu: 'Change Menu',
      ToolTipHireFriends: 'Hire Friends',
      ToolTipMailBox: 'Mail Box',
      ToolTipAwards: 'Awards',
      ToolTipIngredientMarket: 'The Ingredient Market',
      ToolTipPopularity: 'Popularity - more popularity means more customers!',
      ToolTipRestaurantClosed: 'Your restaurant is now closed until your staff get back to work.',
      ToolTipGourmetPointsAndLevel: 'Gourmet Points and Level',
      ToolTipRateThisRestaurant: 'Rate This Restaurant',
      ToolTipLeaveAMessage: 'Leave a Message',
      ToolTipTradeIngredients: 'Trade Ingredients',
      ToolTipTradeLockedIngredients: 'Trade Locked Ingredients',
      ToolTipMusicPlayer: 'Music Player',
      ToolTipPhoto: 'Take a Photo',
      ToolTipFullRoomPhoto: 'Full Room Photo',
      ToolTipCurrentScreenPhoto: 'Current Screen Photo',
      ToolTipAskForIngredients: 'Ask for Ingredients',
      ToolTipClickToPlantSeed: 'Click to plant a seed',
      ToolTipClickToHarvest: 'Click to harvest',
      ToolTipPlayfishCash: 'Playfish Cash',
      ToolTipCoins: 'Coins',
      ToolTipGiftFreeFood: 'Gift Free Food!',
      ToolTipChangeEmployeeOutfit: 'Change employee outfit',
      ToolTipRemoveOutfit: 'Remove outfit',
      ToolTipRemoveAllItems: 'Remove all items',
      ToolTipNotEnoughCoins: 'Not enough coins',
      ToolTipNotEnoughPlayfishCash: 'Not enough Playfish Cash',
      ToolTipNotEnoughIngredients: 'Not enough ingredients',

      // Menu Categories & Dishes
      Recipes: 'Recipes',
      StarterDish: 'Starter',
      MainDish: 'Main',
      DessertDish: 'Dessert',
      DrinkDish: 'Drink',
      DrinksUnlockAtLevel: 'Drinks unlock at level %Level%',
      Select1DishPerCategoryToServe: 'Select 1 Dish per category to serve',
      DishesSelected: '%DishCount% dishes selected',
      NeedToDeselectDishFirst: 'Before you can select any more dishes you need to deselect a dish first.',
      LimitedDishCountDown: 'Limited Dish\n%days% Days %hours% Hours',
      YourDishIsNowLevel10: 'Your dish is now level 10!',
      DishLevelSimple: 'Simple',
      DishLevelStandard: 'Standard',
      DishLevelClassic: 'Classic',
      DishLevelTasty: 'Tasty',
      DishLevelDelicious: 'Delicious',
      DishLevelLuxurious: 'Luxurious',
      DishLevelGourmet: 'Gourmet',
      DishLevelSensational: 'Sensational',
      DishLevelUltimate: 'Ultimate',
      DishLevelRoyal: 'Royal',

      // Shop, Economy & Trading
      BuyHeader: 'Buy:',
      BuyItem: 'Buy %ItemName%',
      SellItem: 'Sell %ItemName% for %ItemSellPrice% coins?',
      BuyGiftItem: 'Buy %ItemName% for %ItemSellPrice%?',
      BuyGiftItemWithCoins: 'Buy %ItemName% for %ItemSellPrice% coins?',
      BuyItemWithPlayfishCash: 'Buy %ItemName% for %ItemPrice% Playfish Cash?',
      ItemCostFree: 'Free',
      ItemEffect: 'Effect:',
      ItemAddedToYourInventory: 'Item has been added to your inventory',
      ItemCanNotBeGifted: 'This item can not be gifted.',
      GiftItemInstruction: 'Please drag an item here to gift it to a friend.',
      SellItemInstruction: 'Please drag an item here to sell it.',
      NotEnoughCoin: "You don't have enough coins to buy this.",
      NeedMoreCoinsToBuyThisItem: 'You need more coins to buy this item',
      NeedMorePlayfishCashToBuyThisItem: 'You need more Playfish Cash to buy this item',
      AddCoins: 'Add Coins!',
      AddPfCash: 'Add PF Cash!',
      AddPlayfishCash: 'Add Playfish Cash',
      BuyCoinsDirectly: 'Buy coins directly',
      ConvertPlayfishCashToCoinsTitle: 'Convert Playfish Cash to Coins',
      ConvertPlayfishCashToCoins: 'Convert %PlayfishCash% Playfish Cash into %Coins% coins?',
      NumberOfCoins: '%coins% coins',
      NumberOfPlayfishCash: '%coins% Playfish Cash',
      CashIngredients: 'Cash Ingredients',
      TodaysFreshIngredients: "These are today's fresh ingredients:",
      PurchaseMissingIngredients: 'Buy missing ingredients?',
      YourCurrentIngredients: 'Your current ingredients',
      SomeonesCurrentIngredients: "%name%'s current ingredients",
      TradeText: 'Trade %ingredient1% for %ingredient2%?',
      TradeAcceptedText: 'You have traded %ingredient1% for %ingredient2%',
      SecureTradeRequest: 'Secure Trade Request',
      SecureTradeAccepted: 'Secure Trade Accepted',
      IngredientTradeDirect: 'Ingredient Trade: Direct',
      IngredientTradeRequest: 'Ingredient Trade: Request',
      IngredientTradeRarityMismatch: 'You can only trade ingredients of the same or less rarity values.',

      // Staff, Inbox & Ratings
      EmployeeOutfit: 'Employee Outfit',
      EmployeeShop: 'Employee Shop:',
      SkinColour: 'Skin Colour',
      HairColour: 'Hair Colour',
      NeedJob: 'Need Job',
      NeedFoodOrRest: 'Need Food Or Rest',
      NeedStove: 'Need Stove',
      JobWaiter: 'Waiter',
      JobChef: 'Chef',
      JobCleaner: 'Janitor',
      RestEmployee: 'Rest',
      SackEmployee: 'Sack',
      NoSlotsToHireEmployees: "You don't have any open slots to hire this employee. Try getting to a higher level or sack one of your current employees first.",
      GourmetPoints: 'Gourmet Points',
      GourmetPointsEarned: 'Gourmet Points Earned',
      NextLevelAt: 'Next Level At:',
      NextUpgrade: 'Next Upgrade:',
      RecentEarning: 'Recent Earnings',
      AssignRatingToRestaurant: 'Please assign a rating to this restaurant',
      Rating1: 'Okay',
      Rating2: 'Average',
      Rating3: 'Good',
      Rating4: 'Excellent',
      Rating5: 'Outstanding',
      InboxMailCount: 'Inbox (%MailCount%)',
      WriteMessage: 'Write a message',
      SendAGift: 'Send a gift',
      PleaseChooseAFriend: 'Please choose a friend:',
      MailFoodQuiz: 'Food Quiz',
      MailCoins: 'Coins',
      Newsletter: 'Newsletter',
      GiftFromSomeone: 'Gift from',
      MessageFromSomeone: 'Message from',

      // Level Up & Progression
      LevelUp: 'Level %RestaurantLevel% !',
      LevelUpFirst: 'The restaurant is now fully functional.',
      LevelUpBiggerRestaurant: 'You now have a bigger restaurant!',
      LevelUpMoreEmployee: 'You can now hire %NumberOfEmployees% Employees!',
      LevelUpMoreDishes: 'You can now serve %NumberOfDishes% dishes per course!',
      LevelUpMoreGardenPlots: 'You have unlocked a new plot!',
      LevelUpLearnAndServeDrinks: 'You can now learn and serve drinks!',
      LevelUpMoreLayouts: 'You have unlocked a new layout to decorate!',
      LevelUpGeneric: 'You have levelled up!',
      LevelUpCashBonus: 'Coins Bonus',
      LevelUpLargerRestaurant: 'Larger restaurant!',
      LevelUpOneMoreEmployee: 'One more employee!',
      LevelUpServeMoreDishes: 'Serve more dishes!',
      LevelUpDrinksUnlocked: 'Drinks unlocked!',
      LevelUpPlotUnlocked: 'Plot unlocked!',
      LevelUpLayoutUnlocked: 'Save a new restaurant layout!',
      LevelUpMaximumLevelReached: 'Maximum level reached!',
      UnlocksAtLevel: 'Unlocks at level %level%',
      Congratulations: 'Congratulations!',
      TrophyAwarded: 'You have been awarded the %AwardName% trophy!',

      // Daily Events & Activities
      DailyFoodQuiz: 'Daily Food Quiz',
      TodaysFreeIngredient: "Today's free ingredient",
      BonusIngredientsTitle: 'Daily Ingredient Giveaway',
      BonusIngredientsText: 'You have logged in %consecutionCount% in a row!',
      BonusIngredientsInstruction: '1 extra ingredient for each consecutive day!',
      FirstFriendVisitBonus: 'First friend visit bonus',
      IngredientBonus: 'Ingredient:',
      ActivityFire: 'Fire! Fire! Can you help me put it out?',
      ActivityWaterLeak: "Help! Plug these LEAKS before we're underwater!",
      ActivityMushroom: 'Help! MUSHROOMS are taking over my garden!',
      ActivitySkunk: 'Help! The SKUNKS are putting people off their food!',
      ActivityBear: 'Help! The SLEEPING BEAR is scaring away customers!',
      ActivityPenguin: 'Help! These PENGUINS are helping themselves to the food!',
      ActivityThanks: 'You did it! Take %activityReward% as thanks for your help!',
      FoodKingPopUp: 'Congratulations, %PlayerName%, you found me! Pick one of these rewards!',
      FoodKingCongrats: "Congratulations! You've been given a new %ItemType% by the Gourmet King!",
      PlantASeed: 'Plant a seed?',
      HarvestPlantToReceive: 'Harvest the plant to receive:',

      // Awards & Challenges
      Awards: 'Awards',
      AwardVisitText: 'Visit %AwardTarget% friends',
      AwardRemoveTrashText: 'Clear %AwardTarget% pieces of trash',
      AwardGiftText: 'Gift %AwardTarget% items',
      AwardTradeText: 'Trade %AwardTarget% ingredients',
      AwardSpendCoinsText: 'Spend %AwardTarget% coins',
      AwardBuyIndoorItemText: 'Buy %AwardTarget% indoor items',
      AwardBuyOutdoorItemText: 'Buy %AwardTarget% outdoor items',
      AwardBuyAvatarItemText: 'Buy %AwardTarget% avatar items',
      AwardRecipeLevel10Text: 'Get %AwardTarget% dish to level 10',
      AwardRateCountText: 'Rate %AwardTarget% restaurants',
      AwardHarvestText: 'Harvest %AwardTarget% plants',
      AwardClearPlateText: 'Clear %AwardTarget% plates manually',
      AwardFixToiletText: 'Fix %AwardTarget% toilets manually',
      AwardRepairItemText: 'Repair %AwardTarget% items manually',
      AwardHelpFriendText: "Help %AwardTarget% friends' restaurants",
      ChallengeTitle: 'Cooking Challenge',
      ChallengeServe: 'Serve %Count% %RecipeName% dishes',
      ChallengeReward: 'Reward',
      ChallengeTimeLeft: 'Time left: %hours%h %minutes%m',
      ChallengeCompleted: 'Challenge Completed!',
      ChallengeTomatoBasilSoup: 'Tomato and Basil Soup',

      // Perks (from lang_en.raw + perk.raw)
      GiftItemWater: 'a glass of water',
      GiftItemApplePerk: 'an apple',
      GiftItemBananaPerk: 'a banana',
      GiftItemSandwich: 'a sandwich',
      GiftItemRubyJuice: 'a glass of Ruby Juice',
      GiftItemHeartLolly: 'a Heart Lolly',
      GiftItemSundae: 'a Sundae',
      GiftItemSweets: 'a bunch of Sweets',
      ItemToolTipWater: 'Add 1 hours to work time!',
      ItemToolTipApplePerk: 'Add 2 hours to work time!',
      ItemToolTipBananaPerk: 'Add 3 hours to work time!',
      ItemToolTipSandwich: 'Add 4 hours to work time!',
      ItemToolTipRubyJuice: 'Add 1 hours to work time!',
      ItemToolTipHeartLolly: 'Add 2 hours to work time!',
      ItemToolTipSundae: 'Add 3 hours to work time!',
      ItemToolTipSweets: 'Add 4 hours to work time!',
      PerkRubyJuice: 'Ruby Juice',
      PerkHeartLolly: 'Lolly',
      PerkSundae: 'Sundae',
      PerkSweets: 'Sweets',
      PerkBasicClean: 'Basic Clean',
      PerkQuickClean: 'Quick Clean',
      PerkDeepClean: 'Deep Clean',
      PerkNewspaper: 'Newspaper Advert',
      PerkTvAd: 'TV Advertisement',
      PerkHireConsultant: 'Hire Consultant',
      PerkDescEnergy25: 'Replenishes 25 energy',
      PerkDescEnergy50: 'Replenishes 50 energy',
      PerkDescEnergy75: 'Replenishes 75 energy',
      PerkDescEnergy100: 'Replenishes 100 energy',
      PerkDescClean6h: 'Keeps restaurant clean for 6 hours',
      PerkDescClean12h: 'Keeps restaurant clean for 12 hours',
      PerkDescClean24h: 'Keeps restaurant clean for 24 hours',
      PerkDescDemand20: 'Keeps customer demand at minimum 20 for 24 hours',
      PerkDescDemand30: 'Keeps customer demand at minimum 30 for 24 hours',
      PerkDescDoubleExp: 'Doubles the restaurant experience gain for 24 hours',
    },

    fr: {
      // Language & System
      LangaugeSelect: 'Choix de la langue :',
      LanguageSelect: 'Choix de la langue :',
      Lang_en: 'English',
      Lang_fr: 'Français',
      Lang_id: 'Bahasa Indonesia',
      Lang_de: 'Deutsch',
      Lang_it: 'Italiano',
      Lang_es: 'Español',
      Yes: 'Oui',
      No: 'Non',
      PleaseWait: 'Veuillez patienter',
      Edit: 'Modifier',
      Uploading: 'Envoi en cours...',
      DoYouWantToSaveAndQuit: 'Voulez-vous sauvegarder et quitter ?',
      GameSaved: 'La partie a été sauvegardée.',
      ToolTipSoundFX: 'Activer/couper les effets sonores',
      ToolTipMusic: 'Activer/couper la musique',
      ToolTipQuality: 'Changer la qualité',
      ToolTipSaveGame: 'Sauvegarder la partie',
      ToolTipFullScreen: 'Mode plein écran',

      // Buttons
      ButtonContinueText: 'Continuer',
      ButtonShareText: 'Partager',
      ButtonCancelText: 'Annuler',
      ButtonSkipText: 'Passer',
      ButtonOkayText: 'OK',
      ButtonLevelUpText: 'Niveau supérieur',
      ButtonLearnText: 'APPRENDRE',
      ShareFeed: 'Partager',
      PlayGame: 'Jouer',
      ClickToPlay: 'Cliquez pour jouer !',
      IDidIt: "C'est fait",
      RemindMeLater: 'Me le rappeler plus tard',

      // Menus, Navigation & Tooltips
      ToolTipShop: 'Boutique',
      ToolTipCashShop: 'Boutique Playfish Cash',
      ToolTipYourItems: 'Vos objets',
      ToolTipGiftFriend: 'Offrir à un ami',
      ToolTipSellAnItem: 'Vendre un objet',
      ToolTipNewThisWeek: 'Nouveautés de la semaine',
      ToolTipStreet: 'Rue',
      ToolTipMyRestaurant: 'Mon Restaurant',
      ToolTipBackToMyStreet: 'Retour à ma rue',
      ToolTipBackToRestaurant: 'Retour au restaurant',
      ToolTipGoToRandomStreet: 'Rue aléatoire',
      ToolTipGourmetStreet: 'Rue Gourmet',
      ToolTipJoinGourmetClub: 'Rejoindre le Club Gourmet',
      ToolTipDecorateTheBuilding: 'Décorer la façade',
      ToolTipDressYourself: "S'habiller",
      ToolTipRedecorate: 'Redécorer',
      ToolTipRestaurantMenu: 'Menu',
      ToolTipChangeMenu: 'Changer le menu',
      ToolTipHireFriends: 'Embaucher des amis',
      ToolTipMailBox: 'Boîte aux lettres',
      ToolTipAwards: 'Trophées',
      ToolTipIngredientMarket: 'Marché aux ingrédients',
      ToolTipPopularity: 'Popularité — plus de popularité attire plus de clients !',
      ToolTipRestaurantClosed: 'Votre restaurant est fermé tant que le personnel se repose.',
      ToolTipGourmetPointsAndLevel: 'Points Gourmet et Niveau',
      ToolTipRateThisRestaurant: 'Noter ce restaurant',
      ToolTipLeaveAMessage: 'Laisser un message',
      ToolTipTradeIngredients: 'Échanger des ingrédients',
      ToolTipTradeLockedIngredients: 'Échanger des ingrédients verrouillés',
      ToolTipMusicPlayer: 'Lecteur de musique',
      ToolTipPhoto: 'Prendre une photo',
      ToolTipFullRoomPhoto: 'Photo de la salle complète',
      ToolTipCurrentScreenPhoto: "Photo de l'écran actuel",
      ToolTipAskForIngredients: 'Demander des ingrédients',
      ToolTipClickToPlantSeed: 'Cliquer pour planter une graine',
      ToolTipClickToHarvest: 'Cliquer pour récolter',
      ToolTipPlayfishCash: 'Playfish Cash',
      ToolTipCoins: 'Pièces',
      ToolTipGiftFreeFood: 'Offrir un en-cas gratuit !',
      ToolTipChangeEmployeeOutfit: "Changer la tenue de l'employé",
      ToolTipRemoveOutfit: 'Retirer la tenue',
      ToolTipRemoveAllItems: 'Tout ranger',
      ToolTipNotEnoughCoins: 'Pas assez de pièces',
      ToolTipNotEnoughPlayfishCash: 'Pas assez de Playfish Cash',
      ToolTipNotEnoughIngredients: "Pas assez d'ingrédients",

      // Menu Categories & Dishes
      Recipes: 'Recettes',
      StarterDish: 'Entrée',
      MainDish: 'Plat',
      DessertDish: 'Dessert',
      DrinkDish: 'Boisson',
      DrinksUnlockAtLevel: 'Boissons débloquées au niveau %Level%',
      Select1DishPerCategoryToServe: 'Choisissez 1 plat par catégorie à servir',
      DishesSelected: '%DishCount% plats sélectionnés',
      NeedToDeselectDishFirst: "Désélectionnez d'abord un plat avant d'en choisir un autre.",
      LimitedDishCountDown: 'Plat limité\n%days% Jours %hours% Heures',
      YourDishIsNowLevel10: 'Votre plat est maintenant au niveau 10 !',
      DishLevelSimple: 'Simple',
      DishLevelStandard: 'Standard',
      DishLevelClassic: 'Classique',
      DishLevelTasty: 'Savoureux',
      DishLevelDelicious: 'Délicieux',
      DishLevelLuxurious: 'Luxueux',
      DishLevelGourmet: 'Gourmet',
      DishLevelSensational: 'Sensationnel',
      DishLevelUltimate: 'Ultime',
      DishLevelRoyal: 'Royal',

      // Shop, Economy & Trading
      BuyHeader: 'Acheter :',
      BuyItem: 'Acheter %ItemName%',
      SellItem: 'Vendre %ItemName% pour %ItemSellPrice% pièces ?',
      BuyGiftItem: 'Acheter %ItemName% pour %ItemSellPrice% ?',
      BuyGiftItemWithCoins: 'Acheter %ItemName% pour %ItemSellPrice% pièces ?',
      BuyItemWithPlayfishCash: 'Acheter %ItemName% pour %ItemPrice% Playfish Cash ?',
      ItemCostFree: 'Gratuit',
      ItemEffect: 'Effet :',
      ItemAddedToYourInventory: "L'objet a été ajouté à votre inventaire",
      ItemCanNotBeGifted: 'Cet objet ne peut pas être offert.',
      GiftItemInstruction: 'Glissez un objet ici pour l’offrir à un ami.',
      SellItemInstruction: 'Glissez un objet ici pour le vendre.',
      NotEnoughCoin: "Vous n'avez pas assez de pièces pour acheter ceci.",
      NeedMoreCoinsToBuyThisItem: "Vous avez besoin de plus de pièces pour acheter cet objet",
      NeedMorePlayfishCashToBuyThisItem: 'Vous avez besoin de plus de Playfish Cash pour acheter cet objet',
      AddCoins: 'Ajouter des pièces !',
      AddPfCash: 'Ajouter du PF Cash !',
      AddPlayfishCash: 'Ajouter du Playfish Cash',
      BuyCoinsDirectly: 'Acheter des pièces directement',
      ConvertPlayfishCashToCoinsTitle: 'Convertir le Playfish Cash en pièces',
      ConvertPlayfishCashToCoins: 'Convertir %PlayfishCash% Playfish Cash en %Coins% pièces ?',
      NumberOfCoins: '%coins% pièces',
      NumberOfPlayfishCash: '%coins% Playfish Cash',
      CashIngredients: 'Ingrédients Cash',
      TodaysFreshIngredients: 'Voici les ingrédients frais du jour :',
      PurchaseMissingIngredients: 'Acheter les ingrédients manquants ?',
      YourCurrentIngredients: 'Vos ingrédients actuels',
      SomeonesCurrentIngredients: 'Ingrédients actuels de %name%',
      TradeText: 'Échanger %ingredient1% contre %ingredient2% ?',
      TradeAcceptedText: 'Vous avez échangé %ingredient1% contre %ingredient2%',
      SecureTradeRequest: "Demande d'échange sécurisé",
      SecureTradeAccepted: 'Échange sécurisé accepté',
      IngredientTradeDirect: "Échange d'ingrédients : Direct",
      IngredientTradeRequest: "Échange d'ingrédients : Demande",
      IngredientTradeRarityMismatch: "Vous ne pouvez échanger que des ingrédients de rareté égale ou inférieure.",

      // Staff, Inbox & Ratings
      EmployeeOutfit: "Tenue d'employé",
      EmployeeShop: 'Boutique employés :',
      SkinColour: 'Teint',
      HairColour: 'Couleur des cheveux',
      NeedJob: 'Sans tâche',
      NeedFoodOrRest: 'Besoin de repos',
      NeedStove: 'Besoin de cuisinière',
      JobWaiter: 'Serveur',
      JobChef: 'Chef',
      JobCleaner: 'Agent de ménage',
      RestEmployee: 'Repos',
      SackEmployee: 'Licencier',
      NoSlotsToHireEmployees: "Vous n'avez plus de place libre pour embaucher cet employé. Passez au niveau supérieur ou licenciez un employé.",
      GourmetPoints: 'Points Gourmet',
      GourmetPointsEarned: 'Points Gourmet gagnés',
      NextLevelAt: 'Niveau suivant à :',
      NextUpgrade: 'Prochaine amélioration :',
      RecentEarning: 'Gains récents',
      AssignRatingToRestaurant: 'Veuillez noter ce restaurant',
      Rating1: 'Correct',
      Rating2: 'Moyen',
      Rating3: 'Bon',
      Rating4: 'Excellent',
      Rating5: 'Exceptionnel',
      InboxMailCount: 'Boîte de réception (%MailCount%)',
      WriteMessage: 'Écrire un message',
      SendAGift: 'Envoyer un cadeau',
      PleaseChooseAFriend: 'Veuillez choisir un ami :',
      MailFoodQuiz: 'Quiz culinaire',
      MailCoins: 'Pièces',
      Newsletter: 'Bulletin',
      GiftFromSomeone: 'Cadeau de',
      MessageFromSomeone: 'Message de',

      // Level Up & Progression
      LevelUp: 'Niveau %RestaurantLevel% !',
      LevelUpFirst: 'Le restaurant est maintenant pleinement opérationnel.',
      LevelUpBiggerRestaurant: 'Votre restaurant est maintenant plus grand !',
      LevelUpMoreEmployee: 'Vous pouvez maintenant embaucher %NumberOfEmployees% employés !',
      LevelUpMoreDishes: 'Vous pouvez maintenant servir %NumberOfDishes% plats par service !',
      LevelUpMoreGardenPlots: 'Vous avez débloqué une nouvelle parcelle !',
      LevelUpLearnAndServeDrinks: 'Vous pouvez maintenant apprendre et servir des boissons !',
      LevelUpMoreLayouts: 'Vous avez débloqué une nouvelle disposition à décorer !',
      LevelUpGeneric: 'Vous avez gagné un niveau !',
      LevelUpCashBonus: 'Bonus de pièces',
      LevelUpLargerRestaurant: 'Restaurant plus grand !',
      LevelUpOneMoreEmployee: 'Un employé de plus !',
      LevelUpServeMoreDishes: 'Servez plus de plats !',
      LevelUpDrinksUnlocked: 'Boissons débloquées !',
      LevelUpPlotUnlocked: 'Parcelle débloquée !',
      LevelUpLayoutUnlocked: 'Enregistrez une nouvelle disposition !',
      LevelUpMaximumLevelReached: 'Niveau maximum atteint !',
      UnlocksAtLevel: 'Débloqué au niveau %level%',
      Congratulations: 'Félicitations !',
      TrophyAwarded: 'Vous avez remporté le trophée %AwardName% !',

      // Daily Events & Activities
      DailyFoodQuiz: 'Quiz culinaire quotidien',
      TodaysFreeIngredient: 'Ingrédient gratuit du jour',
      BonusIngredientsTitle: "Distribution quotidienne d'ingrédients",
      BonusIngredientsText: 'Vous vous êtes connecté %consecutionCount% jours de suite !',
      BonusIngredientsInstruction: '1 ingrédient supplémentaire par jour consécutif !',
      FirstFriendVisitBonus: 'Bonus de première visite chez un ami',
      IngredientBonus: 'Ingrédient :',
      ActivityFire: 'Au feu ! Pouvez-vous m’aider à éteindre l’incendie ?',
      ActivityWaterLeak: 'Au secours ! Colmatez ces FUITES avant d’être inondés !',
      ActivityMushroom: 'Au secours ! Des CHAMPIGNONS envahissent mon jardin !',
      ActivitySkunk: 'Au secours ! Les MOUFETTES font fuir les clients !',
      ActivityBear: 'Au secours ! L’OURS ENDORMI effraie les clients !',
      ActivityPenguin: 'Au secours ! Ces PINGOUINS se servent dans la nourriture !',
      ActivityThanks: 'Bravo ! Prenez %activityReward% en remerciement de votre aide !',
      FoodKingPopUp: 'Félicitations, %PlayerName%, vous m’avez trouvé ! Choisissez une récompense !',
      FoodKingCongrats: 'Félicitations ! Le Roi Gourmet vous a offert un nouveau %ItemType% !',
      PlantASeed: 'Planter une graine ?',
      HarvestPlantToReceive: 'Récoltez la plante pour recevoir :',

      // Awards & Challenges
      Awards: 'Trophées',
      AwardVisitText: 'Visiter %AwardTarget% amis',
      AwardRemoveTrashText: 'Ramasser %AwardTarget% déchets',
      AwardGiftText: 'Offrir %AwardTarget% objets',
      AwardTradeText: 'Échanger %AwardTarget% ingrédients',
      AwardSpendCoinsText: 'Dépenser %AwardTarget% pièces',
      AwardBuyIndoorItemText: "Acheter %AwardTarget% objets d'intérieur",
      AwardBuyOutdoorItemText: "Acheter %AwardTarget% objets d'extérieur",
      AwardBuyAvatarItemText: "Acheter %AwardTarget% objets d'avatar",
      AwardRecipeLevel10Text: 'Amener %AwardTarget% plat au niveau 10',
      AwardRateCountText: 'Noter %AwardTarget% restaurants',
      AwardHarvestText: 'Récolter %AwardTarget% plantes',
      AwardClearPlateText: 'Débarrasser %AwardTarget% assiettes manuellement',
      AwardFixToiletText: 'Réparer %AwardTarget% toilettes manuellement',
      AwardRepairItemText: 'Réparer %AwardTarget% objets manuellement',
      AwardHelpFriendText: 'Aider %AwardTarget% restaurants amis',
      ChallengeTitle: 'Défi Culinaire',
      ChallengeServe: 'Servir %Count% plats de %RecipeName%',
      ChallengeReward: 'Récompense',
      ChallengeTimeLeft: 'Temps restant : %hours%h %minutes%m',
      ChallengeCompleted: 'Défi terminé !',
      ChallengeTomatoBasilSoup: 'Soupe tomate et basilic',

      // Perks
      GiftItemWater: "un verre d'eau",
      GiftItemApplePerk: 'une pomme',
      GiftItemBananaPerk: 'une banane',
      GiftItemSandwich: 'un sandwich',
      GiftItemRubyJuice: 'un verre de Jus Rubis',
      GiftItemHeartLolly: 'une Sucette Cœur',
      GiftItemSundae: 'un Sundae',
      GiftItemSweets: 'des Bonbons',
      ItemToolTipWater: 'Ajoute 1 heure de travail !',
      ItemToolTipApplePerk: 'Ajoute 2 heures de travail !',
      ItemToolTipBananaPerk: 'Ajoute 3 heures de travail !',
      ItemToolTipSandwich: 'Ajoute 4 heures de travail !',
      ItemToolTipRubyJuice: 'Ajoute 1 heure de travail !',
      ItemToolTipHeartLolly: 'Ajoute 2 heures de travail !',
      ItemToolTipSundae: 'Ajoute 3 heures de travail !',
      ItemToolTipSweets: 'Ajoute 4 heures de travail !',
      PerkRubyJuice: 'Jus Rubis',
      PerkHeartLolly: 'Sucette',
      PerkSundae: 'Sundae',
      PerkSweets: 'Bonbons',
      PerkBasicClean: 'Nettoyage simple',
      PerkQuickClean: 'Nettoyage rapide',
      PerkDeepClean: 'Grand nettoyage',
      PerkNewspaper: 'Annonce journal',
      PerkTvAd: 'Publicité TV',
      PerkHireConsultant: 'Engager un consultant',
      PerkDescEnergy25: "Restaure 25 points d'énergie",
      PerkDescEnergy50: "Restaure 50 points d'énergie",
      PerkDescEnergy75: "Restaure 75 points d'énergie",
      PerkDescEnergy100: "Restaure 100 points d'énergie",
      PerkDescClean6h: 'Garde le restaurant propre pendant 6 heures',
      PerkDescClean12h: 'Garde le restaurant propre pendant 12 heures',
      PerkDescClean24h: 'Garde le restaurant propre pendant 24 heures',
      PerkDescDemand20: 'Maintient la demande client à 20 min. pendant 24 heures',
      PerkDescDemand30: 'Maintient la demande client à 30 min. pendant 24 heures',
      PerkDescDoubleExp: "Double le gain d'expérience du restaurant pendant 24 heures",
    },

    id: {
      // Language & System
      LangaugeSelect: 'Pilih bahasa:',
      LanguageSelect: 'Pilih bahasa:',
      Lang_en: 'English',
      Lang_fr: 'Français',
      Lang_id: 'Bahasa Indonesia',
      Lang_de: 'Deutsch',
      Lang_it: 'Italiano',
      Lang_es: 'Español',
      Yes: 'Ya',
      No: 'Tidak',
      PleaseWait: 'Mohon tunggu',
      Edit: 'Ubah',
      Uploading: 'Mengunggah...',
      DoYouWantToSaveAndQuit: 'Apakah Anda ingin menyimpan dan keluar?',
      GameSaved: 'Permainan telah disimpan.',
      ToolTipSoundFX: 'Aktif/nonaktifkan efek suara',
      ToolTipMusic: 'Aktif/nonaktifkan musik',
      ToolTipQuality: 'Ubah kualitas grafis',
      ToolTipSaveGame: 'Simpan permainan',
      ToolTipFullScreen: 'Mode layar penuh',

      // Buttons
      ButtonContinueText: 'Lanjutkan',
      ButtonShareText: 'Bagikan',
      ButtonCancelText: 'Batal',
      ButtonSkipText: 'Lewati',
      ButtonOkayText: 'Oke',
      ButtonLevelUpText: 'Naik Level',
      ButtonLearnText: 'PELAJARI',
      ShareFeed: 'Bagikan',
      PlayGame: 'Mainkan',
      ClickToPlay: 'Klik untuk bermain!',
      IDidIt: 'Sudah dilakukan',
      RemindMeLater: 'Ingatkan nanti',

      // Menus, Navigation & Tooltips
      ToolTipShop: 'Toko',
      ToolTipCashShop: 'Toko Playfish Cash',
      ToolTipYourItems: 'Barang Anda',
      ToolTipGiftFriend: 'Kirim Hadiah ke Teman',
      ToolTipSellAnItem: 'Jual Barang',
      ToolTipNewThisWeek: 'Baru minggu ini',
      ToolTipStreet: 'Jalanan',
      ToolTipMyRestaurant: 'Restoranku',
      ToolTipBackToMyStreet: 'Kembali ke Jalanku',
      ToolTipBackToRestaurant: 'Kembali ke Restoran',
      ToolTipGoToRandomStreet: 'Ke Jalan Acak',
      ToolTipGourmetStreet: 'Ke Jalan Gourmet',
      ToolTipJoinGourmetClub: 'Gabung Klub Gourmet',
      ToolTipDecorateTheBuilding: 'Dekorasi Eksterior',
      ToolTipDressYourself: 'Ganti Penampilan',
      ToolTipRedecorate: 'Dekorasi Ulang',
      ToolTipRestaurantMenu: 'Menu',
      ToolTipChangeMenu: 'Ubah Menu',
      ToolTipHireFriends: 'Rekrut Teman',
      ToolTipMailBox: 'Kotak Surat',
      ToolTipAwards: 'Penghargaan',
      ToolTipIngredientMarket: 'Pasar Bahan Segar',
      ToolTipPopularity: 'Popularitas — makin tinggi popularitas, makin banyak pelanggan!',
      ToolTipRestaurantClosed: 'Restoran sedang tutup hingga staf kembali bekerja.',
      ToolTipGourmetPointsAndLevel: 'Poin Gourmet dan Level',
      ToolTipRateThisRestaurant: 'Beri Nilai Restoran Ini',
      ToolTipLeaveAMessage: 'Tulis Pesan',
      ToolTipTradeIngredients: 'Tukar Bahan',
      ToolTipTradeLockedIngredients: 'Tukar Bahan Terkunci',
      ToolTipMusicPlayer: 'Pemutar Musik',
      ToolTipPhoto: 'Ambil Foto',
      ToolTipFullRoomPhoto: 'Foto Seluruh Ruangan',
      ToolTipCurrentScreenPhoto: 'Foto Layar Saat Ini',
      ToolTipAskForIngredients: 'Minta Bahan',
      ToolTipClickToPlantSeed: 'Klik untuk menanam bibit',
      ToolTipClickToHarvest: 'Klik untuk memanen',
      ToolTipPlayfishCash: 'Playfish Cash',
      ToolTipCoins: 'Koin',
      ToolTipGiftFreeFood: 'Kirim Camilan Gratis!',
      ToolTipChangeEmployeeOutfit: 'Ubah seragam staf',
      ToolTipRemoveOutfit: 'Lepas pakaian',
      ToolTipRemoveAllItems: 'Simpan semua barang',
      ToolTipNotEnoughCoins: 'Koin tidak cukup',
      ToolTipNotEnoughPlayfishCash: 'Playfish Cash tidak cukup',
      ToolTipNotEnoughIngredients: 'Bahan tidak cukup',

      // Menu Categories & Dishes
      Recipes: 'Resep',
      StarterDish: 'Pembuka',
      MainDish: 'Utama',
      DessertDish: 'Penutup',
      DrinkDish: 'Minuman',
      DrinksUnlockAtLevel: 'Minuman terbuka di level %Level%',
      Select1DishPerCategoryToServe: 'Pilih 1 hidangan per kategori untuk disajikan',
      DishesSelected: '%DishCount% hidangan dipilih',
      NeedToDeselectDishFirst: 'Batalkan pilihan hidangan lain terlebih dahulu sebelum memilih yang baru.',
      LimitedDishCountDown: 'Hidangan Terbatas\n%days% Hari %hours% Jam',
      YourDishIsNowLevel10: 'Hidangan Anda kini mencapai level 10!',
      DishLevelSimple: 'Sederhana',
      DishLevelStandard: 'Standar',
      DishLevelClassic: 'Klasik',
      DishLevelTasty: 'Gurih',
      DishLevelDelicious: 'Lezat',
      DishLevelLuxurious: 'Mewah',
      DishLevelGourmet: 'Gourmet',
      DishLevelSensational: 'Sensasional',
      DishLevelUltimate: 'Istimewa',
      DishLevelRoyal: 'Kerajaan',

      // Shop, Economy & Trading
      BuyHeader: 'Beli:',
      BuyItem: 'Beli %ItemName%',
      SellItem: 'Jual %ItemName% seharga %ItemSellPrice% koin?',
      BuyGiftItem: 'Beli %ItemName% seharga %ItemSellPrice%?',
      BuyGiftItemWithCoins: 'Beli %ItemName% seharga %ItemSellPrice% koin?',
      BuyItemWithPlayfishCash: 'Beli %ItemName% seharga %ItemPrice% Playfish Cash?',
      ItemCostFree: 'Gratis',
      ItemEffect: 'Efek:',
      ItemAddedToYourInventory: 'Barang telah ditambahkan ke inventaris',
      ItemCanNotBeGifted: 'Barang ini tidak dapat dihadiahkan.',
      GiftItemInstruction: 'Seret barang ke sini untuk dihadiahkan ke teman.',
      SellItemInstruction: 'Seret barang ke sini untuk dijual.',
      NotEnoughCoin: 'Koin Anda tidak cukup untuk membeli ini.',
      NeedMoreCoinsToBuyThisItem: 'Anda memerlukan lebih banyak koin untuk membeli barang ini',
      NeedMorePlayfishCashToBuyThisItem: 'Anda memerlukan lebih banyak Playfish Cash untuk membeli barang ini',
      AddCoins: 'Tambah Koin!',
      AddPfCash: 'Tambah PF Cash!',
      AddPlayfishCash: 'Tambah Playfish Cash',
      BuyCoinsDirectly: 'Beli koin langsung',
      ConvertPlayfishCashToCoinsTitle: 'Tukar Playfish Cash ke Koin',
      ConvertPlayfishCashToCoins: 'Tukar %PlayfishCash% Playfish Cash menjadi %Coins% koin?',
      NumberOfCoins: '%coins% koin',
      NumberOfPlayfishCash: '%coins% Playfish Cash',
      CashIngredients: 'Bahan Cash',
      TodaysFreshIngredients: 'Inilah bahan-bahan segar hari ini:',
      PurchaseMissingIngredients: 'Beli bahan yang kurang?',
      YourCurrentIngredients: 'Bahan Anda saat ini',
      SomeonesCurrentIngredients: 'Bahan %name% saat ini',
      TradeText: 'Tukar %ingredient1% dengan %ingredient2%?',
      TradeAcceptedText: 'Anda telah menukar %ingredient1% dengan %ingredient2%',
      SecureTradeRequest: 'Permintaan Tukar Aman',
      SecureTradeAccepted: 'Tukar Aman Diterima',
      IngredientTradeDirect: 'Tukar Bahan: Langsung',
      IngredientTradeRequest: 'Tukar Bahan: Permintaan',
      IngredientTradeRarityMismatch: 'Anda hanya dapat menukar bahan dengan tingkat kelangkaan yang sama atau lebih rendah.',

      // Staff, Inbox & Ratings
      EmployeeOutfit: 'Seragam Staf',
      EmployeeShop: 'Toko Staf:',
      SkinColour: 'Warna Kulit',
      HairColour: 'Warna Rambut',
      NeedJob: 'Butuh Tugas',
      NeedFoodOrRest: 'Butuh Makan / Istirahat',
      NeedStove: 'Butuh Kompor',
      JobWaiter: 'Pelayan',
      JobChef: 'Koki',
      JobCleaner: 'Petugas Kebersihan',
      RestEmployee: 'Istirahat',
      SackEmployee: 'Berhentikan',
      NoSlotsToHireEmployees: 'Tidak ada slot kosong untuk merekrut staf ini. Naikkan level restoran atau berhentikan salah satu staf terlebih dahulu.',
      GourmetPoints: 'Poin Gourmet',
      GourmetPointsEarned: 'Poin Gourmet Diperoleh',
      NextLevelAt: 'Level Berikutnya:',
      NextUpgrade: 'Peningkatan Berikutnya:',
      RecentEarning: 'Pendapatan Terbaru',
      AssignRatingToRestaurant: 'Beri penilaian untuk restoran ini',
      Rating1: 'Cukup',
      Rating2: 'Biasa',
      Rating3: 'Bagus',
      Rating4: 'Sangat Bagus',
      Rating5: 'Luar Biasa',
      InboxMailCount: 'Kotak Masuk (%MailCount%)',
      WriteMessage: 'Tulis pesan',
      SendAGift: 'Kirim hadiah',
      PleaseChooseAFriend: 'Pilih seorang teman:',
      MailFoodQuiz: 'Kuis Kuliner',
      MailCoins: 'Koin',
      Newsletter: 'Buletin',
      GiftFromSomeone: 'Hadiah dari',
      MessageFromSomeone: 'Pesan dari',

      // Level Up & Progression
      LevelUp: 'Level %RestaurantLevel%!',
      LevelUpFirst: 'Restoran kini beroperasi penuh.',
      LevelUpBiggerRestaurant: 'Restoran Anda kini lebih luas!',
      LevelUpMoreEmployee: 'Anda kini dapat merekrut %NumberOfEmployees% staf!',
      LevelUpMoreDishes: 'Anda kini dapat menyajikan %NumberOfDishes% hidangan per kategori!',
      LevelUpMoreGardenPlots: 'Anda telah membuka petak kebun baru!',
      LevelUpLearnAndServeDrinks: 'Anda kini dapat mempelajari dan menyajikan minuman!',
      LevelUpMoreLayouts: 'Anda telah membuka tata letak baru untuk didekorasi!',
      LevelUpGeneric: 'Anda telah naik level!',
      LevelUpCashBonus: 'Bonus Koin',
      LevelUpLargerRestaurant: 'Restoran lebih luas!',
      LevelUpOneMoreEmployee: 'Satu staf tambahan!',
      LevelUpServeMoreDishes: 'Sajikan lebih banyak hidangan!',
      LevelUpDrinksUnlocked: 'Minuman terbuka!',
      LevelUpPlotUnlocked: 'Petak kebun terbuka!',
      LevelUpLayoutUnlocked: 'Simpan tata letak restoran baru!',
      LevelUpMaximumLevelReached: 'Level maksimum tercapai!',
      UnlocksAtLevel: 'Terbuka di level %level%',
      Congratulations: 'Selamat!',
      TrophyAwarded: 'Anda menerima piala %AwardName%!',

      // Daily Events & Activities
      DailyFoodQuiz: 'Kuis Kuliner Harian',
      TodaysFreeIngredient: 'Bahan gratis hari ini',
      BonusIngredientsTitle: 'Bonus Bahan Harian',
      BonusIngredientsText: 'Anda telah masuk %consecutionCount% hari berturut-turut!',
      BonusIngredientsInstruction: '1 bahan ekstra untuk setiap hari berturut-turut!',
      FirstFriendVisitBonus: 'Bonus kunjungan teman pertama',
      IngredientBonus: 'Bahan:',
      ActivityFire: 'Kebakaran! Bisa bantu memadamkannya?',
      ActivityWaterLeak: 'Tolong! Tambal KEBOCORAN ini sebelum kebanjiran!',
      ActivityMushroom: 'Tolong! JAMUR menguasai kebunku!',
      ActivitySkunk: 'Tolong! SIGUNG membuat pelanggan kehilangan selera makan!',
      ActivityBear: 'Tolong! BERUANG TIDUR menakuti pelanggan!',
      ActivityPenguin: 'Tolong! PINGUIN ini mengambil makanan seenaknya!',
      ActivityThanks: 'Berhasil! Terima %activityReward% sebagai ucapan terima kasih!',
      FoodKingPopUp: 'Selamat, %PlayerName%, kamu menemukanku! Pilih salah satu hadiah ini!',
      FoodKingCongrats: 'Selamat! Kamu mendapat %ItemType% baru dari Raja Gourmet!',
      PlantASeed: 'Tanam bibit?',
      HarvestPlantToReceive: 'Panen tanaman untuk mendapatkan:',

      // Awards & Challenges
      Awards: 'Penghargaan',
      AwardVisitText: 'Kunjungi %AwardTarget% teman',
      AwardRemoveTrashText: 'Bersihkan %AwardTarget% sampah',
      AwardGiftText: 'Kirim %AwardTarget% hadiah',
      AwardTradeText: 'Tukar %AwardTarget% bahan',
      AwardSpendCoinsText: 'Belanjakan %AwardTarget% koin',
      AwardBuyIndoorItemText: 'Beli %AwardTarget% barang dalam ruangan',
      AwardBuyOutdoorItemText: 'Beli %AwardTarget% barang luar ruangan',
      AwardBuyAvatarItemText: 'Beli %AwardTarget% barang avatar',
      AwardRecipeLevel10Text: 'Tingkatkan %AwardTarget% hidangan ke level 10',
      AwardRateCountText: 'Beri nilai %AwardTarget% restoran',
      AwardHarvestText: 'Panen %AwardTarget% tanaman',
      AwardClearPlateText: 'Bersihkan %AwardTarget% piring secara manual',
      AwardFixToiletText: 'Perbaiki %AwardTarget% toilet secara manual',
      AwardRepairItemText: 'Perbaiki %AwardTarget% barang secara manual',
      AwardHelpFriendText: 'Bantu %AwardTarget% restoran teman',
      ChallengeTitle: 'Tantangan Memasak',
      ChallengeServe: 'Sajikan %Count% hidangan %RecipeName%',
      ChallengeReward: 'Hadiah',
      ChallengeTimeLeft: 'Sisa waktu: %hours%j %minutes%m',
      ChallengeCompleted: 'Tantangan Selesai!',
      ChallengeTomatoBasilSoup: 'Sup Tomat dan Kemangi',

      // Perks
      GiftItemWater: 'segelas air',
      GiftItemApplePerk: 'sebuah apel',
      GiftItemBananaPerk: 'sebuah pisang',
      GiftItemSandwich: 'roti lapis',
      GiftItemRubyJuice: 'segelas Jus Rubi',
      GiftItemHeartLolly: 'Permen Loli Hati',
      GiftItemSundae: 'Es Krim Sundae',
      GiftItemSweets: 'sekumpulan Permen',
      ItemToolTipWater: 'Tambah 1 jam waktu kerja!',
      ItemToolTipApplePerk: 'Tambah 2 jam waktu kerja!',
      ItemToolTipBananaPerk: 'Tambah 3 jam waktu kerja!',
      ItemToolTipSandwich: 'Tambah 4 jam waktu kerja!',
      ItemToolTipRubyJuice: 'Tambah 1 jam waktu kerja!',
      ItemToolTipHeartLolly: 'Tambah 2 jam waktu kerja!',
      ItemToolTipSundae: 'Tambah 3 jam waktu kerja!',
      ItemToolTipSweets: 'Tambah 4 jam waktu kerja!',
      PerkRubyJuice: 'Jus Rubi',
      PerkHeartLolly: 'Loli',
      PerkSundae: 'Sundae',
      PerkSweets: 'Permen',
      PerkBasicClean: 'Bersih Dasar',
      PerkQuickClean: 'Bersih Cepat',
      PerkDeepClean: 'Bersih Menyeluruh',
      PerkNewspaper: 'Iklan Koran',
      PerkTvAd: 'Iklan TV',
      PerkHireConsultant: 'Sewa Konsultan',
      PerkDescEnergy25: 'Memulihkan 25 energi',
      PerkDescEnergy50: 'Memulihkan 50 energi',
      PerkDescEnergy75: 'Memulihkan 75 energi',
      PerkDescEnergy100: 'Memulihkan 100 energi',
      PerkDescClean6h: 'Menjaga restoran tetap bersih selama 6 jam',
      PerkDescClean12h: 'Menjaga restoran tetap bersih selama 12 jam',
      PerkDescClean24h: 'Menjaga restoran tetap bersih selama 24 jam',
      PerkDescDemand20: 'Menjaga minat pelanggan minimal 20 selama 24 jam',
      PerkDescDemand30: 'Menjaga minat pelanggan minimal 30 selama 24 jam',
      PerkDescDoubleExp: 'Menggandakan perolehan poin pengalaman selama 24 jam',
    },
  };

  function readSavedLang() {
    try {
      const saved = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      if (saved && LANGS.includes(saved)) return saved;
    } catch {
      // ignore storage access errors
    }
    return 'en';
  }

  let currentLang = readSavedLang();

  function interpolate(str, vars) {
    if (!vars || typeof vars !== 'object') return str;
    return str.replace(/%([A-Za-z0-9_]+)%/g, (m, k) =>
      Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m
    );
  }

  function t(key, fallback, vars) {
    if (typeof key !== 'string' || !key) return fallback !== undefined ? fallback : '';
    let fb = fallback;
    let params = vars;
    if (fallback && typeof fallback === 'object' && vars === undefined) {
      params = fallback;
      fb = undefined;
    }
    const table = DICT[currentLang] || DICT.en;
    let val = Object.prototype.hasOwnProperty.call(table, key)
      ? table[key]
      : (Object.prototype.hasOwnProperty.call(DICT.en, key) ? DICT.en[key] : undefined);
    if (val === undefined) {
      val = fb !== undefined ? String(fb) : key;
    }
    return params ? interpolate(val, params) : val;
  }

  function has(key, lang) {
    const table = DICT[lang || currentLang];
    return !!(table && Object.prototype.hasOwnProperty.call(table, key));
  }

  function getLang() {
    return currentLang;
  }

  function setLang(code) {
    const next = String(code || '').toLowerCase().trim();
    if (!LANGS.includes(next)) return false;
    const prev = currentLang;
    currentLang = next;
    try {
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    try {
      if (root.document && root.document.documentElement) {
        root.document.documentElement.lang = next;
      }
    } catch {
      // ignore DOM errors
    }
    if (prev !== next) {
      try {
        if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
          root.dispatchEvent(new root.CustomEvent('rc-lang-change', {
            detail: { lang: next, prev },
          }));
        }
      } catch {
        // ignore event errors
      }
    }
    return true;
  }

  async function loadRaw(lang, url) {
    const code = String(lang || '').toLowerCase().trim();
    if (!LANGS.includes(code) || typeof root.fetch !== 'function') return 0;
    const res = await root.fetch(url);
    if (!res.ok) return 0;
    const parsed = parseRawXml(await res.text());
    const target = DICT[code] || (DICT[code] = {});
    let added = 0;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && !Object.prototype.hasOwnProperty.call(target, k)) {
        target[k] = v;
        added++;
      }
    }
    return added;
  }

  const api = {
    t,
    setLang,
    getLang,
    langs: LANGS.slice(),
    ready: true,
    has,
    parseRawXml,
    loadRaw,
  };

  root.RC_I18N = api;
})(typeof window !== 'undefined' ? window : globalThis);
