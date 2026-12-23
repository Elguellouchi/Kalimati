// mots-lieux.js — Lot AL (A21-22) : les noms des lieux et des scènes, et les mots dessinés de leurs tableaux, dans les langues étrangères.
// Avant, un enfant réglé en espagnol voyait et entendait « Chez le dentiste », « Bouche », « Toboggan ».
// La darija et l'arabe passent par textes-ar-*.js et le lexique ; l'amazigh attend un relecteur (rien n'est inventé).
// Dépendances : aucune.
// API exportée : TITRES_LIEUX, MOTS_DESSINES.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-lot-al-a21.mjs.

// Lieux de place-boards.js ; « scene: » = grandes scènes de scenes.js.
export const TITRES_LIEUX = {
  en: {
    'dentiste': 'At the dentist', 'medecin': 'At the doctor', 'ecole': 'At school', 'magasin': 'At the shop', 'mosquee': 'At the mosque', 'parc': 'At the park',
    'restaurant': 'At the restaurant', 'coiffeur': 'At the hairdresser', 'voiture': 'In the car', 'scene:cuisine': 'The kitchen', 'scene:chambre': 'The bedroom', 'scene:bain': 'The bathroom',
    'scene:parc': 'The park',
  },
  es: {
    'dentiste': 'En el dentista', 'medecin': 'En el médico', 'ecole': 'En la escuela', 'magasin': 'En la tienda', 'mosquee': 'En la mezquita', 'parc': 'En el parque',
    'restaurant': 'En el restaurante', 'coiffeur': 'En la peluquería', 'voiture': 'En el coche', 'scene:cuisine': 'La cocina', 'scene:chambre': 'El dormitorio', 'scene:bain': 'El baño',
    'scene:parc': 'El parque',
  },
  de: {
    'dentiste': 'Beim Zahnarzt', 'medecin': 'Beim Arzt', 'ecole': 'In der Schule', 'magasin': 'Im Laden', 'mosquee': 'In der Moschee', 'parc': 'Im Park',
    'restaurant': 'Im Restaurant', 'coiffeur': 'Beim Friseur', 'voiture': 'Im Auto', 'scene:cuisine': 'Die Küche', 'scene:chambre': 'Das Schlafzimmer', 'scene:bain': 'Das Badezimmer',
    'scene:parc': 'Der Park',
  },
  it: {
    'dentiste': 'Dal dentista', 'medecin': 'Dal medico', 'ecole': 'A scuola', 'magasin': 'Al negozio', 'mosquee': 'In moschea', 'parc': 'Al parco',
    'restaurant': 'Al ristorante', 'coiffeur': 'Dal parrucchiere', 'voiture': 'In macchina', 'scene:cuisine': 'La cucina', 'scene:chambre': 'La camera da letto', 'scene:bain': 'Il bagno',
    'scene:parc': 'Il parco',
  },
  pt: {
    'dentiste': 'No dentista', 'medecin': 'No médico', 'ecole': 'Na escola', 'magasin': 'Na loja', 'mosquee': 'Na mesquita', 'parc': 'No parque',
    'restaurant': 'No restaurante', 'coiffeur': 'No cabeleireiro', 'voiture': 'No carro', 'scene:cuisine': 'A cozinha', 'scene:chambre': 'O quarto', 'scene:bain': 'A casa de banho',
    'scene:parc': 'O parque',
  },
  nl: {
    'dentiste': 'Bij de tandarts', 'medecin': 'Bij de dokter', 'ecole': 'Op school', 'magasin': 'In de winkel', 'mosquee': 'In de moskee', 'parc': 'In het park',
    'restaurant': 'In het restaurant', 'coiffeur': 'Bij de kapper', 'voiture': 'In de auto', 'scene:cuisine': 'De keuken', 'scene:chambre': 'De slaapkamer', 'scene:bain': 'De badkamer',
    'scene:parc': 'Het park',
  },
  tr: {
    'dentiste': 'Dişçide', 'medecin': 'Doktorda', 'ecole': 'Okulda', 'magasin': 'Markette', 'mosquee': 'Camide', 'parc': 'Parkta',
    'restaurant': 'Restoranda', 'coiffeur': 'Kuaförde', 'voiture': 'Arabada', 'scene:cuisine': 'Mutfak', 'scene:chambre': 'Yatak odası', 'scene:bain': 'Banyo',
    'scene:parc': 'Park',
  },
  zh: {
    'dentiste': '看牙医', 'medecin': '看医生', 'ecole': '在学校', 'magasin': '在商店', 'mosquee': '在清真寺', 'parc': '在公园',
    'restaurant': '在餐厅', 'coiffeur': '在理发店', 'voiture': '在车上', 'scene:cuisine': '厨房', 'scene:chambre': '卧室', 'scene:bain': '浴室',
    'scene:parc': '公园',
  },
};

// Clé : l'identifiant du mot dessiné (text-to-picto.js, extraConcepts). Lu par locales.js comme un mot de carte.
export const MOTS_DESSINES = {
  en: {
    'extra:bouche': 'Mouth', 'extra:dents': 'Teeth', 'extra:bravo': 'Well done', 'extra:tete': 'Head', 'extra:ventre': 'Tummy', 'extra:main': 'Hand',
    'extra:pharmacie': 'Pharmacy', 'extra:crayon': 'Pencil', 'extra:cahier': 'Notebook', 'extra:livre': 'Book', 'extra:ciseaux': 'Scissors', 'extra:tapis': 'Rug',
    'extra:toboggan': 'Slide', 'extra:frites': 'Fries', 'extra:cheveux': 'Hair', 'extra:peigne': 'Comb', 'extra:lit': 'Bed', 'extra:douche': 'Shower',
    'extra:savon': 'Soap', 'extra:serviette': 'Towel', 'extra:chien': 'Dog', 'extra:oiseau': 'Bird',
  },
  es: {
    'extra:bouche': 'Boca', 'extra:dents': 'Dientes', 'extra:bravo': 'Bravo', 'extra:tete': 'Cabeza', 'extra:ventre': 'Barriga', 'extra:main': 'Mano',
    'extra:pharmacie': 'Farmacia', 'extra:crayon': 'Lápiz', 'extra:cahier': 'Cuaderno', 'extra:livre': 'Libro', 'extra:ciseaux': 'Tijeras', 'extra:tapis': 'Alfombra',
    'extra:toboggan': 'Tobogán', 'extra:frites': 'Patatas fritas', 'extra:cheveux': 'Pelo', 'extra:peigne': 'Peine', 'extra:lit': 'Cama', 'extra:douche': 'Ducha',
    'extra:savon': 'Jabón', 'extra:serviette': 'Toalla', 'extra:chien': 'Perro', 'extra:oiseau': 'Pájaro',
  },
  de: {
    'extra:bouche': 'Mund', 'extra:dents': 'Zähne', 'extra:bravo': 'Bravo', 'extra:tete': 'Kopf', 'extra:ventre': 'Bauch', 'extra:main': 'Hand',
    'extra:pharmacie': 'Apotheke', 'extra:crayon': 'Bleistift', 'extra:cahier': 'Heft', 'extra:livre': 'Buch', 'extra:ciseaux': 'Schere', 'extra:tapis': 'Teppich',
    'extra:toboggan': 'Rutsche', 'extra:frites': 'Pommes', 'extra:cheveux': 'Haare', 'extra:peigne': 'Kamm', 'extra:lit': 'Bett', 'extra:douche': 'Dusche',
    'extra:savon': 'Seife', 'extra:serviette': 'Handtuch', 'extra:chien': 'Hund', 'extra:oiseau': 'Vogel',
  },
  it: {
    'extra:bouche': 'Bocca', 'extra:dents': 'Denti', 'extra:bravo': 'Bravo', 'extra:tete': 'Testa', 'extra:ventre': 'Pancia', 'extra:main': 'Mano',
    'extra:pharmacie': 'Farmacia', 'extra:crayon': 'Matita', 'extra:cahier': 'Quaderno', 'extra:livre': 'Libro', 'extra:ciseaux': 'Forbici', 'extra:tapis': 'Tappeto',
    'extra:toboggan': 'Scivolo', 'extra:frites': 'Patatine fritte', 'extra:cheveux': 'Capelli', 'extra:peigne': 'Pettine', 'extra:lit': 'Letto', 'extra:douche': 'Doccia',
    'extra:savon': 'Sapone', 'extra:serviette': 'Asciugamano', 'extra:chien': 'Cane', 'extra:oiseau': 'Uccello',
  },
  pt: {
    'extra:bouche': 'Boca', 'extra:dents': 'Dentes', 'extra:bravo': 'Bravo', 'extra:tete': 'Cabeça', 'extra:ventre': 'Barriga', 'extra:main': 'Mão',
    'extra:pharmacie': 'Farmácia', 'extra:crayon': 'Lápis', 'extra:cahier': 'Caderno', 'extra:livre': 'Livro', 'extra:ciseaux': 'Tesoura', 'extra:tapis': 'Tapete',
    'extra:toboggan': 'Escorrega', 'extra:frites': 'Batatas fritas', 'extra:cheveux': 'Cabelo', 'extra:peigne': 'Pente', 'extra:lit': 'Cama', 'extra:douche': 'Duche',
    'extra:savon': 'Sabonete', 'extra:serviette': 'Toalha', 'extra:chien': 'Cão', 'extra:oiseau': 'Pássaro',
  },
  nl: {
    'extra:bouche': 'Mond', 'extra:dents': 'Tanden', 'extra:bravo': 'Goed zo', 'extra:tete': 'Hoofd', 'extra:ventre': 'Buik', 'extra:main': 'Hand',
    'extra:pharmacie': 'Apotheek', 'extra:crayon': 'Potlood', 'extra:cahier': 'Schrift', 'extra:livre': 'Boek', 'extra:ciseaux': 'Schaar', 'extra:tapis': 'Tapijt',
    'extra:toboggan': 'Glijbaan', 'extra:frites': 'Friet', 'extra:cheveux': 'Haar', 'extra:peigne': 'Kam', 'extra:lit': 'Bed', 'extra:douche': 'Douche',
    'extra:savon': 'Zeep', 'extra:serviette': 'Handdoek', 'extra:chien': 'Hond', 'extra:oiseau': 'Vogel',
  },
  tr: {
    'extra:bouche': 'Ağız', 'extra:dents': 'Dişler', 'extra:bravo': 'Aferin', 'extra:tete': 'Baş', 'extra:ventre': 'Karın', 'extra:main': 'El',
    'extra:pharmacie': 'Eczane', 'extra:crayon': 'Kurşun kalem', 'extra:cahier': 'Defter', 'extra:livre': 'Kitap', 'extra:ciseaux': 'Makas', 'extra:tapis': 'Halı',
    'extra:toboggan': 'Kaydırak', 'extra:frites': 'Patates kızartması', 'extra:cheveux': 'Saç', 'extra:peigne': 'Tarak', 'extra:lit': 'Yatak', 'extra:douche': 'Duş',
    'extra:savon': 'Sabun', 'extra:serviette': 'Havlu', 'extra:chien': 'Köpek', 'extra:oiseau': 'Kuş',
  },
  zh: {
    'extra:bouche': '嘴巴', 'extra:dents': '牙齿', 'extra:bravo': '真棒', 'extra:tete': '头', 'extra:ventre': '肚子', 'extra:main': '手',
    'extra:pharmacie': '药店', 'extra:crayon': '铅笔', 'extra:cahier': '本子', 'extra:livre': '书', 'extra:ciseaux': '剪刀', 'extra:tapis': '地毯',
    'extra:toboggan': '滑梯', 'extra:frites': '薯条', 'extra:cheveux': '头发', 'extra:peigne': '梳子', 'extra:lit': '床', 'extra:douche': '淋浴',
    'extra:savon': '肥皂', 'extra:serviette': '毛巾', 'extra:chien': '狗', 'extra:oiseau': '鸟',
  },
};
