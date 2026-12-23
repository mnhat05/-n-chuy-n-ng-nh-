const $ = id => document.getElementById(id);
const img = $('preview'), video = $('video'), canvas = $('overlay');
const stage = document.querySelector('.stage');
const ctx = canvas.getContext('2d');

let stream = null, running = false;
let mode = null;
let me = null, saving = false;
let lastFiltered = [], lastSceneLabels = [];
let lastBackground = null;
let lastAnalyzedRegions = 0;
let lastMs = 0, lastName = '', lastW = 0, lastH = 0;
let inferenceRun = 0;
let regions = [], draftRegion = null, dragStart = null, dragPointer = null;
let busy = false, cameraPending = false, imageReady = false, imageUrl = null;

const recognitionOptions = ['extendedModel', 'sceneModel'];
const scanOptions = [...document.querySelectorAll('input[name="scanMode"]')];
const AUTO_THRESHOLD = .35;

let model = null, imageClassifier = null, openWorldDetector = null;
let corePromise = null, classifierPromise = null, extendedPromise = null;
const scriptPromises = new Map();
const MAX_INPUT_EDGE = 1280;

// Chỉ dùng các nhãn địa điểm rõ ràng để suy ra bối cảnh.
const SCENE_PLACES = new Map([
  ['seashore', 'bờ biển'], ['beach', 'bãi biển'], ['lakeside', 'ven hồ'],
  ['valley', 'thung lũng'], ['alp', 'vùng núi cao'], ['cliff', 'vách đá'],
  ['promontory', 'mũi đất ven biển'], ['sandbar', 'doi cát'], ['volcano', 'núi lửa'],
  ['coral reef', 'rạn san hô'], ['geyser', 'mạch nước phun'],
  ['restaurant', 'nhà hàng'], ['bakery', 'tiệm bánh'], ['grocery store', 'cửa hàng thực phẩm'],
  ['bookshop', 'hiệu sách'], ['barbershop', 'tiệm cắt tóc'], ['shoe shop', 'cửa hàng giày'],
  ['library', 'thư viện'], ['cinema', 'rạp chiếu phim'], ['toyshop', 'cửa hàng đồ chơi'],
  ['barn', 'nhà kho nông trại'], ['boathouse', 'nhà chứa thuyền'], ['lumbermill', 'xưởng cưa'],
  ['greenhouse', 'nhà kính'], ['patio', 'sân hiên'], ['pier', 'cầu tàu'],
  ['church', 'nhà thờ'], ['mosque', 'nhà thờ Hồi giáo'], ['monastery', 'tu viện'],
  ['palace', 'cung điện'], ['castle', 'lâu đài'], ['park', 'công viên'],
  ['garden', 'khu vườn'], ['forest', 'khu rừng'], ['living room', 'phòng khách'],
  ['bedroom', 'phòng ngủ'], ['bathroom', 'phòng tắm'], ['kitchen', 'nhà bếp'],
  ['office', 'văn phòng'], ['street', 'đường phố'], ['city street', 'đường phố']
]);

const SCENE_SUBTYPES = new Map([
  ['labrador retriever', ['dog', 'chó Labrador']], ['golden retriever', ['dog', 'chó Golden Retriever']],
  ['german shepherd', ['dog', 'chó Becgie Đức']], ['border collie', ['dog', 'chó Border Collie']],
  ['french bulldog', ['dog', 'chó Bulldog Pháp']], ['siberian husky', ['dog', 'chó Husky']],
  ['beagle', ['dog', 'chó Beagle']], ['pug', ['dog', 'chó Pug']],
  ['persian cat', ['cat', 'mèo Ba Tư']], ['siamese cat', ['cat', 'mèo Xiêm']],
  ['sports car', ['car', 'ô tô thể thao']], ['minivan', ['car', 'xe minivan']],
  ['pickup', ['truck', 'xe bán tải']], ['school bus', ['bus', 'xe buýt trường học']]
]);

const SCENE_EXACT_LABELS = new Map([
  ['oxcart', 'xe bò kéo'], ['ox', 'bò'], ['water buffalo', 'trâu nước'],
  ['park bench', 'ghế băng'], ['parking meter', 'đồng hồ tính phí đỗ xe'],
  ['street sign', 'biển tên đường'], ['notebook', 'máy tính xách tay'],
  ['streetcar', 'xe điện'], ['hay', 'cỏ khô'], ['picket fence', 'hàng rào gỗ'],
  ['stone wall', 'tường đá'], ['chainlink fence', 'hàng rào lưới'],
  ['passenger car', 'toa tàu chở khách'], ['studio couch', 'ghế sofa dạng giường']
]);

const SCENE_LABEL_HINTS = [
  ['pedestrian street', 'đường phố'], ['city street', 'đường phố'], ['street', 'đường phố'],
  ['sidewalk', 'vỉa hè'], ['crosswalk', 'đường qua đường'], ['promenade', 'đường đi dạo'],
  ['park', 'công viên'], ['public park', 'công viên'], ['garden', 'khu vườn'],
  ['boardwalk', 'đường ven biển'], ['pedestrian zone', 'khu vực dành cho người đi bộ'],
  ['jean, blue jean, denim', 'quần jean'], ['blue jean', 'quần jean'], ['denim', 'vải denim'],
  ['clog, geta, patten, sabot', 'guốc gỗ'], ['clog', 'guốc gỗ'], ['geta', 'guốc geta'],
  ['patten', 'guốc đế cao'], ['sabot', 'dép sục'], ['crutch', 'nạng'],
  ['traffic light', 'đèn giao thông'], ['mobile phone', 'điện thoại'], ['cellular telephone', 'điện thoại'],
  ['computer mouse', 'chuột máy tính'], ['hot dog', 'xúc xích'], ['ice cream', 'kem'],
  ['sports car', 'xe thể thao'], ['mountain bike', 'xe đạp địa hình'], ['running shoe', 'giày thể thao'],
  ['water bottle', 'chai nước'], ['wine glass', 'ly uống rượu'], ['coffee mug', 'cốc cà phê'],
  ['fire engine', 'xe cứu hỏa'], ['ambulance', 'xe cứu thương'], ['airliner', 'máy bay'],
  ['motor scooter', 'xe tay ga'], ['pickup truck', 'xe bán tải'], ['school bus', 'xe buýt trường học'],
  ['french loaf', 'ổ bánh mì'], ['cheeseburger', 'bánh mì kẹp phô mai'], ['espresso', 'cà phê espresso'],
  ['golden retriever', 'chó'], ['labrador retriever', 'chó'], ['german shepherd', 'chó'],
  ['pencil sharpener', 'gọt bút chì'], ['pencil box', 'hộp bút'], ['pencil case', 'hộp bút'],
  ['ballpoint', 'bút bi'], ['fountain pen', 'bút máy'], ['ballpoint pen', 'bút bi'],
  ['eyeglasses', 'kính mắt'], ['sunglasses', 'kính râm'], ['spectacles', 'kính mắt'],
  ['ruler', 'thước kẻ'], ['eraser', 'cục tẩy'], ['notebook', 'vở'], ['marker', 'bút đánh dấu'], ['pencil', 'bút chì'],
  ['french bulldog', 'chó'], ['great dane', 'chó'], ['border collie', 'chó'],
  ['retriever', 'chó'], ['terrier', 'chó'], ['spaniel', 'chó'], ['shepherd', 'chó'],
  ['bulldog', 'chó'], ['poodle', 'chó'], ['beagle', 'chó'], ['chihuahua', 'chó'],
  ['rottweiler', 'chó'], ['doberman', 'chó'], ['husky', 'chó'], ['pug', 'chó'],
  ['persian cat', 'mèo'], ['siamese cat', 'mèo'], ['egyptian cat', 'mèo'],
  ['grocery store', 'siêu thị'], ['bookshop', 'hiệu sách'], ['barbershop', 'tiệm cắt tóc'],
  ['living room', 'phòng khách'], ['bedroom', 'phòng ngủ'], ['bathroom', 'phòng tắm'],
  ['kitchen', 'nhà bếp'], ['restaurant', 'nhà hàng'], ['cafeteria', 'căng tin'],
  ['stadium', 'sân vận động'], ['airport', 'sân bay'], ['church', 'nhà thờ'],
  ['snowmobile', 'xe trượt tuyết'], ['lawn mower', 'máy cắt cỏ'], ['streetcar', 'xe điện'],
  ['guinea pig', 'chuột lang'], ['goldfish', 'cá vàng'], ['dolphin', 'cá heo'],
  ['squirrel', 'sóc'], ['raccoon', 'gấu mèo'], ['otter', 'rái cá'], ['shark', 'cá mập'],
  ['eagle', 'đại bàng'], ['owl', 'cú mèo'], ['parrot', 'vẹt'], ['swan', 'thiên nga'],
  ['crane', 'sếu'], ['ram', 'cừu đực'], ['tup', 'cừu đực'],
  ['ostrich', 'đà điểu'], ['struthio camelus', 'đà điểu'],
  ['sparrow', 'chim sẻ'], ['peacock', 'công'],
  ['hair dryer', 'máy sấy tóc'], ['toothbrush', 'bàn chải đánh răng'], ['remote control', 'điều khiển từ xa'],
  ['strawberry', 'dâu tây'], ['pineapple', 'dứa'], ['watermelon', 'dưa hấu'], ['lemon', 'chanh'],
  ['banana', 'chuối'], ['orange', 'cam'], ['apple', 'táo'], ['pizza', 'pizza'], ['sandwich', 'bánh mì kẹp'],
  ['hamburger', 'bánh hamburger'], ['cake', 'bánh ngọt'], ['donut', 'bánh vòng'], ['coffee', 'cà phê'],
  ['refrigerator', 'tủ lạnh'], ['microwave', 'lò vi sóng'], ['toaster', 'máy nướng bánh'],
  ['keyboard', 'bàn phím'], ['laptop', 'máy tính xách tay'], ['computer', 'máy tính'],
  ['television', 'ti vi'], ['monitor', 'màn hình'], ['camera', 'máy ảnh'], ['phone', 'điện thoại'],
  ['guitar', 'đàn guitar'], ['piano', 'đàn piano'], ['violin', 'đàn violin'], ['microphone', 'micro'],
  ['backpack', 'ba lô'], ['handbag', 'túi xách'], ['suitcase', 'va li'], ['umbrella', 'ô/dù'],
  ['sunglasses', 'kính râm'], ['glasses', 'kính'], ['sandal', 'dép'], ['shoe', 'giày'],
  ['chair', 'ghế'], ['sofa', 'ghế sofa'], ['couch', 'ghế sofa'], ['desk', 'bàn làm việc'],
  ['table', 'bàn'], ['bed', 'giường'], ['lamp', 'đèn'], ['flower', 'hoa'], ['plant', 'cây'],
  ['tree', 'cây'], ['cat', 'mèo'], ['kitten', 'mèo con'], ['dog', 'chó'], ['puppy', 'chó con'],
  ['bird', 'chim'], ['fish', 'cá'], ['horse', 'ngựa'], ['cow', 'bò'], ['sheep', 'cừu'],
  ['rabbit', 'thỏ'], ['turtle', 'rùa'], ['snake', 'rắn'], ['elephant', 'voi'], ['bear', 'gấu'],
  ['lion', 'sư tử'], ['tiger', 'hổ'], ['monkey', 'khỉ'], ['zebra', 'ngựa vằn'],
  ['giraffe', 'hươu cao cổ'], ['deer', 'hươu'], ['fox', 'cáo'], ['wolf', 'sói'],
  ['person', 'người'], ['baby', 'em bé'], ['boy', 'bé trai'], ['girl', 'bé gái'],
  ['mountain', 'núi'], ['beach', 'bãi biển'], ['seashore', 'bờ biển'], ['waterfall', 'thác nước'],
  ['forest', 'rừng'], ['volcano', 'núi lửa'], ['bridge', 'cây cầu'], ['building', 'tòa nhà']
];

const ZEROSHOT_LABELS = [
  ['dog','chó'], ['cat','mèo'], ['bird','chim'], ['fish','cá'], ['tiger','hổ'],
  ['lion','sư tử'], ['elephant','voi'], ['giraffe','hươu cao cổ'], ['zebra','ngựa vằn'],
  ['deer','hươu'], ['horse','ngựa'], ['cow','bò'], ['buffalo','trâu'], ['goat','dê'],
  ['sheep','cừu'], ['rabbit','thỏ'], ['hamster','chuột hamster'], ['guinea pig','chuột lang'],
  ['squirrel','sóc'], ['rat','chuột'], ['mouse','chuột'], ['bat','dơi'], ['bear','gấu'],
  ['monkey','khỉ'], ['panda','gấu trúc'], ['kangaroo','chuột túi'], ['chicken','gà'],
  ['duck','vịt'], ['goose','ngỗng'], ['turkey','gà tây'], ['owl','cú'], ['eagle','đại bàng'],
  ['peacock','con công'], ['parrot','vẹt'], ['sparrow','chim sẻ'], ['pigeon','bồ câu'],
  ['penguin','chim cánh cụt'], ['snake','rắn'], ['lizard','thằn lằn'], ['frog','ếch'],
  ['turtle','rùa'], ['tortoise','rùa cạn'], ['crocodile','cá sấu'], ['gecko','tắc kè'],
  ['bee','ong'], ['butterfly','bướm'], ['dragonfly','chuồn chuồn'], ['ant','kiến'],
  ['spider','nhện'], ['mosquito','muỗi'], ['ladybug','bọ rùa'], ['grasshopper','châu chấu'],
  ['snail','ốc'], ['crab','cua'], ['lobster','tôm hùm'], ['shrimp','tôm'],
  ['octopus','bạch tuộc'], ['jellyfish','sứa'], ['starfish','sao biển'], ['seahorse','cá ngựa'],
  ['goldfish','cá vàng'], ['shark','cá mập'], ['dolphin','cá heo'], ['whale','cá voi'],
  ['seal','hải cẩu'], ['penguin','chim cánh cụt'],
  ['tree','cây'], ['palm tree','cây cọ'], ['pine tree','cây thông'], ['oak tree','cây sồi'],
  ['bamboo','cây tre'], ['bonsai','cây cảnh bonsai'], ['houseplant','cây trồng trong nhà'],
  ['flower','hoa'], ['rose','hoa hồng'], ['sunflower','hoa hướng dương'], ['lotus','hoa sen'],
  ['orchid','hoa lan'], ['tulip','hoa tulip'], ['daisy','hoa cúc'], ['plant pot','chậu cây'],
  ['leaf','lá cây'], ['grass','cỏ'], ['fern','dương xỉ'], ['moss','rêu'], ['cactus','xương rồng'],
  ['vegetable','rau củ'], ['lettuce','rau xà lách'], ['cabbage','bắp cải'], ['spinach','rau bina'],
  ['tomato','cà chua'], ['potato','khoai tây'], ['carrot','cà rốt'], ['broccoli','bông cải xanh'],
  ['corn','ngô'], ['rice','lúa gạo'], ['mushroom','nấm'], ['watermelon','dưa hấu'],
  ['fruit','trái cây'], ['apple','táo'], ['banana','chuối'], ['orange','cam'], ['grape','nho'],
  ['strawberry','dâu tây'], ['pineapple','dứa'], ['mango','xoài'], ['peach','đào'],
  ['pear','lê'], ['lemon','chanh'], ['coconut','dừa'], ['papaya','đu đủ'], ['durian','sầu riêng'],
  ['broom','chổi'], ['mop','cây lau nhà'], ['bucket','xô'], ['dustpan','hót rác'],
  ['fan','quạt'], ['desk fan','quạt để bàn'], ['ceiling fan','quạt trần'], ['air conditioner','máy điều hòa'],
  ['chair','ghế'], ['table','bàn'], ['desk','bàn làm việc'], ['bed','giường'], ['sofa','ghế sofa'],
  ['wardrobe','tủ quần áo'], ['cabinet','tủ'], ['bookshelf','kệ sách'], ['drawer','ngăn kéo'],
  ['lamp','đèn'], ['table lamp','đèn bàn'], ['floor lamp','đèn sàn'], ['chandelier','đèn chùm'],
  ['telephone','điện thoại'], ['mobile phone','điện thoại di động'], ['laptop','máy tính xách tay'],
  ['computer','máy tính'], ['keyboard','bàn phím'], ['computer mouse','chuột máy tính'],
  ['tablet','máy tính bảng'], ['camera','máy ảnh'], ['television','ti vi'], ['monitor','màn hình'],
  ['printer','máy in'], ['speaker','loa'], ['headphones','tai nghe'], ['microphone','micro'],
  ['bicycle','xe đạp'], ['motorcycle','xe máy'], ['car','ô tô'], ['bus','xe buýt'],
  ['truck','xe tải'], ['train','tàu hỏa'], ['airplane','máy bay'], ['boat','thuyền'],
  ['refrigerator','tủ lạnh'], ['microwave','lò vi sóng'], ['oven','lò nướng'], ['washing machine','máy giặt'],
  ['vacuum cleaner','máy hút bụi'], ['rice cooker','nồi cơm điện'], ['kettle','ấm đun'],
  ['plate','đĩa'], ['bowl','bát'], ['cup','cốc'], ['glass','ly'], ['bottle','chai'],
  ['fork','nĩa'], ['knife','dao'], ['spoon','thìa'], ['wooden spoon','thìa gỗ'],
  ['chopsticks','đũa'], ['cutting board','thớt'], ['pan','chảo'], ['pot','nồi'],
  ['book','sách'], ['pencil','bút chì'], ['pen','bút'], ['notebook','vở'], ['ruler','thước kẻ'],
  ['backpack','ba lô'], ['handbag','túi xách'], ['suitcase','vali'], ['umbrella','ô'],
  ['clothing','quần áo'], ['shirt','áo sơ mi'], ['pants','quần'], ['dress','váy'],
  ['hat','nón'], ['shoe','giày'], ['sock','tất'],
  ['clock','đồng hồ'], ['mirror','gương'], ['picture frame','khung ảnh'], ['calendar','lịch'],
  ['door','cửa'], ['window','cửa sổ'], ['stair','cầu thang'], ['bedroom','phòng ngủ'],
  ['living room','phòng khách'], ['kitchen','nhà bếp'], ['bathroom','phòng tắm'], ['office','văn phòng'],
  ['garden','khu vườn'], ['park','công viên'], ['forest','khu rừng'], ['mountain','núi'],
  ['beach','bãi biển'], ['sea','biển'], ['river','con sông'], ['lake','hồ']
];

function translateScenePredictions(predictions) {
  const bestByLabel = new Map();
  predictions.forEach(prediction => {
    if (!Number.isFinite(prediction.probability) || prediction.probability < 0 || prediction.probability > 1) return;
    const rawLabel = String(prediction.className || '').toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!rawLabel) return;
    const aliases = rawLabel.split(',').map(name => name.trim());
    const primary = aliases[0];
    const names = [rawLabel, ...aliases];
    const place = SCENE_PLACES.get(primary);
    const subtype = SCENE_SUBTYPES.get(primary);
    const match = SCENE_LABEL_HINTS.find(([term]) => names.includes(term));
    const general = ZEROSHOT_LABELS.find(([term]) => names.includes(term));
    const cocoLabel = aliases.map(classNameVi).find(name => name !== 'đối tượng khác');
    const label = place || subtype?.[1] || SCENE_EXACT_LABELS.get(primary) || match?.[1] || general?.[1] || cocoLabel || primary;
    if (!bestByLabel.has(label) || bestByLabel.get(label).probability < prediction.probability) {
      bestByLabel.set(label, { label, en: primary, place, subjectClass: subtype?.[0], probability: prediction.probability });
    }
  });
  return [...bestByLabel.values()].sort((a, b) => b.probability - a.probability);
}

function predictionLabel(prediction) {
  if (prediction && prediction.displayLabel) return prediction.displayLabel;
  if (typeof prediction === 'string') {
    if (prediction.startsWith('openworld:')) {
      const match = OPEN_WORLD_LABELS.find(([english]) => 'openworld:' + english === prediction);
      return match ? match[1] : 'vật thể';
    }
  }
  if (prediction && typeof prediction.class === 'string' && prediction.class.startsWith('openworld:')) {
    return predictionLabel(prediction.class);
  }
  return classNameVi(typeof prediction === 'string' ? prediction : prediction.class);
}

function getScanMode() {
  return document.querySelector('input[name="scanMode"]:checked')?.value || 'balanced';
}

function getImageTiles(image, scanMode = getScanMode()) {
  const width = image.width, height = image.height;
  if (scanMode === 'balanced' && Math.max(width, height) < 480) return [];
  const ratio = scanMode === 'maximum' ? .58 : .68;
  const tileWidth = Math.max(1, Math.round(width * ratio));
  const tileHeight = Math.max(1, Math.round(height * ratio));
  if (tileWidth < 16 || tileHeight < 16) return [];
  const positions = scanMode === 'maximum' ? [0, .5, 1] : [0, 1];
  const lefts = new Set(positions.map(position => Math.round((width - tileWidth) * position)));
  const tops = new Set(positions.map(position => Math.round((height - tileHeight) * position)));
  return [...tops].flatMap(top => [...lefts].map(left => ({ left, top, width: tileWidth, height: tileHeight })));
}

function intersectBoxes([x, y, w, h], [left, top, otherWidth, otherHeight]) {
  const overlapLeft = Math.max(x, left), overlapTop = Math.max(y, top);
  return [overlapLeft, overlapTop,
    Math.max(0, Math.min(x + w, left + otherWidth) - overlapLeft),
    Math.max(0, Math.min(y + h, top + otherHeight) - overlapTop)];
}

const boxArea = box => box[2] * box[3];

function boxIoU(a, b) {
  const intersection = boxArea(intersectBoxes(a, b));
  return intersection / (boxArea(a) + boxArea(b) - intersection || 1);
}

function clipDetection(item, width, height) {
  if (!Array.isArray(item.bbox) || item.bbox.length !== 4 || !item.bbox.every(Number.isFinite) ||
      !Number.isFinite(item.score) || item.score < .10 || item.score > 1) return null;
  const bbox = intersectBoxes(item.bbox, [0, 0, width, height]);
  return boxArea(bbox) > 0 ? { ...item, bbox } : null;
}

function recognitionKey(value) {
  const name = sceneObjectClass(value);
  if (/\bfan$/.test(name)) return 'fan';
  if (/\bchair$/.test(name)) return 'chair';
  if (name === 'wooden table' || name === 'dining table' || name === 'table') return 'table';
  if (name === 'television') return 'tv';
  if (name === 'phone' || name === 'mobile phone') return 'cell phone';
  if (name === 'remote control') return 'remote';
  if (name === 'wooden broom') return 'broom';
  return name;
}

function sameDetectionFamily(first, second) {
  const families = [
    ['car', 'truck', 'bus'],
    ['bottle', 'vase', 'wine glass', 'cup'],
    ['plant', 'potted plant', 'flower pot'],
    ['table', 'desk'],
    ['lamp', 'table lamp', 'ceiling lamp', 'light fixture']
  ];
  return families.some(family => family.includes(first) && family.includes(second));
}

function competingDetectionLabels(first, second) {
  return first !== second && (sameDetectionFamily(first, second) ||
    [ANIMAL_CLASSES, VEHICLE_CLASSES, FRUIT_CLASSES].some(group => group.has(first) && group.has(second)));
}

function isDetectionFragment(part, whole, intersection) {
  const partArea = boxArea(part.bbox), wholeArea = boxArea(whole.bbox);
  const ratio = partArea / wholeArea;
  const covered = intersection / partArea;
  if (ratio < .18 || ratio > .80) return false;
  const [x, y, w, h] = part.bbox, [left, top, fullWidth, fullHeight] = whole.bbox;
  if (part.clippedEdges?.length && !whole.clippedEdges?.length) {
    if (covered >= .88) return true;
    if (covered >= .72 && whole.score - part.score >= .15) {
      const extension = { left: x - left, top: y - top, right: left + fullWidth - x - w, bottom: top + fullHeight - y - h };
      if (part.clippedEdges.some(edge => extension[edge] >= .04 * (edge === 'left' || edge === 'right' ? w : h))) return true;
    }
  }
  const sharesSide = Math.min(Math.abs(x - left), Math.abs(x + w - left - fullWidth)) <= fullWidth * .09;
  const sharesEnd = Math.min(Math.abs(y - top), Math.abs(y + h - top - fullHeight)) <= fullHeight * .09;
  return covered >= .90 && ((sharesSide && sharesEnd) ||
    (whole.score - part.score >= .10 && ((w >= .65 * fullWidth && sharesSide) || (h >= .65 * fullHeight && sharesEnd))));
}

function isConflictingDetection(part, whole, intersection) {
  if (!intersection || part.source !== 'coco' || whole.source !== 'coco' || whole.score < .85 ||
      !competingDetectionLabels(recognitionKey(part.class), recognitionKey(whole.class))) return false;

  const partArea = boxArea(part.bbox), wholeArea = boxArea(whole.bbox);
  const coverage = intersection / partArea, ratio = partArea / wholeArea;
  const sameObject = intersection / (partArea + wholeArea - intersection) >= .70;
  const fullVersusTile = whole.scanPass === 'region' && part.scanPass === 'tile';
  const stronglyCutTile = fullVersusTile && part.clippedEdges?.length && whole.score - part.score >= .15;
  const fragment = ratio >= .22 && ratio <= .85 && (coverage >= .87 || (stronglyCutTile && coverage >= .80)) &&
    (isDetectionFragment(part, whole, intersection) || (fullVersusTile && coverage >= .94 && ratio >= .30));

  // A reliable whole-region prediction has more visual context than a partial tile.
  if (fullVersusTile && whole.score >= part.score - .04 && (fragment || sameObject)) return true;

  const cutAtDifferentEdge = part.clippedEdges?.some(edge => !whole.clippedEdges?.includes(edge));
  return whole.score - part.score >= .12 &&
    (sameObject || (fragment && (cutAtDifferentEdge || part.scanPass === 'tile')));
}

function coversTwoDetections(item, selected) {
  const box = item.bbox, area = boxArea(box);
  const supports = selected.filter(other => recognitionKey(other.class) === recognitionKey(item.class) &&
    other.score - item.score >= .20 && boxArea(intersectBoxes(box, other.bbox)) >= .25 * area &&
    boxArea(intersectBoxes(box, other.bbox)) >= .30 * boxArea(other.bbox));
  for (let i = 0; i < supports.length; i++) {
    for (let j = i + 1; j < supports.length; j++) {
      const a = supports[i].bbox, b = supports[j].bbox, shared = intersectBoxes(a, b);
      if (boxArea(shared) >= .25 * Math.min(boxArea(a), boxArea(b))) continue;
      const combined = boxArea(intersectBoxes(a, box)) + boxArea(intersectBoxes(b, box)) - boxArea(intersectBoxes(shared, box));
      if (combined < .80 * area) continue;
      const center = (bounds, axis) => bounds[axis] + bounds[axis + 2] / 2;
      const axis = Math.abs(center(a, 0) - center(b, 0)) / box[2] >= Math.abs(center(a, 1) - center(b, 1)) / box[3] ? 0 : 1;
      const near = Math.min(center(a, axis), center(b, axis)), far = Math.max(center(a, axis), center(b, axis));
      const margin = .07 * box[axis + 2];
      if (box[axis] <= near + margin && box[axis] + box[axis + 2] >= far - margin &&
          center(box, axis) > near && center(box, axis) < far) return true;
    }
  }
  return false;
}

function mergeDetections(predictions) {
  const regionCandidates = predictions.filter(item => item.source === 'coco' && item.scanPass === 'region' && item.score >= .55);
  const regionEvidence = regionCandidates.filter(item => !regionCandidates.some(other => other !== item &&
    isConflictingDetection(item, other, boxArea(intersectBoxes(item.bbox, other.bbox)))));
  const supportedTiles = new Set(predictions.filter(item => item.scanPass === 'tile' && regionEvidence.some(other => {
    if (recognitionKey(item.class) !== recognitionKey(other.class)) return false;
    const overlap = boxArea(intersectBoxes(item.bbox, other.bbox));
    return boxIoU(item.bbox, other.bbox) >= .45 || overlap >= .80 * boxArea(item.bbox);
  })));
  const sorted = predictions.filter(item => item.scanPass !== 'tile' || supportedTiles.has(item) ||
    !regionEvidence.some(other => isConflictingDetection(item, other, boxArea(intersectBoxes(item.bbox, other.bbox)))))
    .sort((a, b) => b.score - a.score);
  const fragments = [];
  let selected = [];
  for (const item of sorted) {
    const replacements = new Set();
    const key = recognitionKey(item.class);
    const duplicate = selected.some(other => {
      const intersection = boxArea(intersectBoxes(item.bbox, other.bbox));
      if (!intersection) return false;
      const otherKey = recognitionKey(other.class);
      const sameClass = key === otherKey, family = sameDetectionFamily(key, otherKey);
      const iou = boxIoU(item.bbox, other.bbox);
      if (!supportedTiles.has(item) && isConflictingDetection(item, other, intersection)) return true;
      if (!supportedTiles.has(other) && isConflictingDetection(other, item, intersection)) {
        replacements.add(other);
        return false;
      }
      if (sameClass || family) {
        if (isDetectionFragment(other, item, intersection)) {
          replacements.add(other);
          return false;
        }
        if (isDetectionFragment(item, other, intersection)) {
          if (item.clippedEdges?.length) fragments.push(item);
          return true;
        }
        if (sameClass && iou >= .70 && other.clippedEdges?.length && !item.clippedEdges?.length &&
            item.score >= other.score - .15) {
          replacements.add(other);
          return false;
        }
      }
      return (sameClass && iou >= .50) || (family && iou >= .68) ||
        (iou >= .90 && other.score - item.score >= .10) ||
        (item.source === 'owl' && other.source === 'owl' && iou >= .78);
    });
    if (duplicate || coversTwoDetections(item, selected)) continue;
    if (item.clippedEdges?.length && fragments.some(fragment => recognitionKey(fragment.class) === key &&
      item.clippedEdges.some(edge => fragment.clippedEdges.includes(edge)) && boxIoU(item.bbox, fragment.bbox) >= .82)) continue;
    selected = selected.filter(other => !replacements.has(other));
    selected.push(item);
  }
  return selected.sort((a, b) => b.score - a.score);
}

async function detectImageWithTiles(image, scanMode = getScanMode()) {
  const detections = (await model.detect(image, 100, .10))
    .map(item => clipDetection({ ...item, source: 'coco', scanPass: 'region' }, image.width, image.height)).filter(Boolean);
  const tiles = getImageTiles(image, scanMode);
  const tile = document.createElement('canvas');
  try {
    for (const { left, top, width, height } of tiles) {
      const scale = Math.min(1.5, Math.max(1, 768 / Math.max(width, height)));
      tile.width = Math.max(1, Math.round(width * scale));
      tile.height = Math.max(1, Math.round(height * scale));
      const ctx = tile.getContext('2d');
      ctx.drawImage(image, left, top, width, height, 0, 0, tile.width, tile.height);
      const scaleX = width / tile.width, scaleY = height / tile.height;
      for (const raw of await model.detect(tile, 100, .10)) {
        const item = clipDetection({ ...raw, source: 'coco', scanPass: 'tile' }, tile.width, tile.height);
        if (!item) continue;
        const [x, y, w, h] = item.bbox;
        const edges = [];
        if (left > 0 && x <= tile.width * .035) edges.push('left');
        if (top > 0 && y <= tile.height * .035) edges.push('top');
        if (left + width < image.width && x + w >= tile.width * .965) edges.push('right');
        if (top + height < image.height && y + h >= tile.height * .965) edges.push('bottom');
        detections.push({ ...item, clippedEdges: edges,
          bbox: [left + x * scaleX, top + y * scaleY, w * scaleX, h * scaleY] });
      }
    }
    return mergeDetections(detections);
  } finally {
    tile.width = tile.height = 0;
  }
}

function coveredBoxFraction(box, rectangles) {
  const intersections = rectangles.map(rect => intersectBoxes(box, rect)).filter(rect => boxArea(rect) > 0);
  const xs = [...new Set(intersections.flatMap(([x, , w]) => [x, x + w]))].sort((a, b) => a - b);
  let covered = 0;
  for (let i = 1; i < xs.length; i++) {
    const left = xs[i - 1], right = xs[i];
    const ranges = intersections.filter(([x, , w]) => x < right && x + w > left)
      .map(([, y, , h]) => [y, y + h]).sort((a, b) => a[0] - b[0]);
    let end = -Infinity, length = 0;
    for (const [top, bottom] of ranges) {
      length += Math.max(0, bottom - Math.max(top, end));
      end = Math.max(end, bottom);
    }
    covered += (right - left) * length;
  }
  return covered / (boxArea(box) || 1);
}

function maskedOpenWorldImage(image, recognized) {
  const boxes = recognized.map(item => item.bbox);
  if (coveredBoxFraction([0, 0, image.width, image.height], boxes) >= .995) return null;
  if (!boxes.length) return image;
  const search = document.createElement('canvas');
  search.width = image.width;
  search.height = image.height;
  const context = search.getContext('2d');
  context.drawImage(image, 0, 0);
  context.fillStyle = '#b5b5b5';
  for (const box of boxes) context.fillRect(...box);
  return search;
}

function isNewOpenWorldObject(item, recognized) {
  return coveredBoxFraction(item.bbox, recognized.map(other => other.bbox)) < .38 &&
    recognized.every(other => boxIoU(item.bbox, other.bbox) < .28 &&
      boxArea(intersectBoxes(item.bbox, other.bbox)) < .80 * boxArea(other.bbox));
}

const OPEN_WORLD_LABELS = [
  ['a fan','quạt'], ['an electric fan','quạt điện'], ['a standing fan','quạt đứng'],
  ['a pedestal fan','quạt đứng'], ['a floor fan','quạt đứng'],
  ['a ceiling fan','quạt trần'], ['a desk fan','quạt để bàn'], ['a table fan','quạt để bàn'],
  ['a chair','ghế'], ['an office chair','ghế văn phòng'], ['a wooden chair','ghế gỗ'],
  ['a table','bàn'], ['a desk','bàn làm việc'], ['a dining table','bàn ăn'],
  ['a wooden table','bàn gỗ'], ['a laptop','máy tính xách tay'], ['a computer monitor','màn hình máy tính'],
  ['a keyboard','bàn phím'], ['a mouse','chuột máy tính'], ['a television','ti vi'],
  ['a broom','chổi'], ['a wooden broom','chổi gỗ'], ['a mop','cây lau nhà'], ['a dustpan','hót rác'],
  ['a bucket','xô'], ['a clothes hanger','móc treo quần áo'], ['a vacuum cleaner','máy hút bụi'],
  ['a plant','cây'], ['a potted plant','cây trong chậu'], ['a flower','hoa'], ['a flower pot','chậu hoa'],
  ['a leaf','lá cây'], ['a palm leaf','lá cọ'], ['a wooden shelf','kệ gỗ'], ['a cabinet','tủ'],
  ['a drawer','ngăn kéo'], ['a refrigerator','tủ lạnh'], ['a microwave','lò vi sóng'],
  ['an air conditioner','máy điều hòa'], ['a lamp','đèn'], ['a table lamp','đèn bàn'],
  ['a ceiling lamp','đèn trần'], ['a light fixture','đèn'],
  ['a cat','mèo'], ['a dog','chó'], ['a bird','chim'], ['a rabbit','thỏ'], ['a squirrel','sóc'],
  ['a person','người'], ['a hand','bàn tay'], ['a phone','điện thoại'], ['a remote control','điều khiển'],
  ['a cup','cốc'], ['a bowl','bát'], ['a plate','đĩa'], ['a bottle','chai'], ['a book','quyển sách'],
  ['a paper','tờ giấy'], ['a pillow','gối'], ['a bed','giường'], ['a sofa','ghế sofa'],
  ['a window','cửa sổ'], ['a door','cửa'], ['a curtain','rèm cửa'], ['a mirror','gương'],
  ['a bicycle','xe đạp'], ['a car','ô tô'], ['a motorcycle','xe máy']
];
const FAN_OPEN_WORLD_LABELS = OPEN_WORLD_LABELS.filter(([english]) => english.includes('fan'));

async function detectOpenWorld(image, labels = OPEN_WORLD_LABELS) {
  if (!openWorldDetector) return [];
  const candidateLabels = labels.map(([english]) => english);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const resized = document.createElement('canvas');
  const scale = Math.min(1, 1024 / Math.max(width, height));
  resized.width = Math.max(1, Math.round(width * scale));
  resized.height = Math.max(1, Math.round(height * scale));
  const scaleX = width / resized.width, scaleY = height / resized.height;
  resized.getContext('2d').drawImage(image, 0, 0, resized.width, resized.height);
  const dataUrl = resized.toDataURL('image/jpeg', .90);
  resized.width = resized.height = 0;
  let result;
  try {
    result = await openWorldDetector(dataUrl, candidateLabels, {
      threshold: .18,
      top_k: 40
    });
  } catch (error) {
    throw new Error('Bộ phát hiện mở rộng gặp lỗi: ' + error.message);
  }
  const resultRows = Array.isArray(result)
    ? result
    : (result && Array.isArray(result.results) ? result.results : []);
  return resultRows.flatMap(item => {
    const rawLabel = String(item.label || '').toLowerCase();
    const match = labels.find(([english]) => english === rawLabel);
    const score = Number(item.score);
    if (!match || !Number.isFinite(score) || score < .18 || score > 1) return [];
    const box = item.box || {};
    const xmin = Number(box.xmin ?? box[0]);
    const ymin = Number(box.ymin ?? box[1]);
    const xmax = Number(box.xmax ?? box[2]);
    const ymax = Number(box.ymax ?? box[3]);
    if (![xmin, ymin, xmax, ymax].every(Number.isFinite) || xmax <= xmin || ymax <= ymin) return [];
    const detection = clipDetection({
      class: 'openworld:' + match[0],
      source: 'owl',
      score,
      bbox: [xmin * scaleX, ymin * scaleY, (xmax - xmin) * scaleX, (ymax - ymin) * scaleY],
      displayLabel: match[1]
    }, width, height);
    return detection ? [detection] : [];
  }).slice(0, 40);
}

async function classifyImageWithTiles(image) {
  const predictions = [];
  if (imageClassifier) {
    try {
      const result = await imageClassifier.classify(image, 10);
      if (Array.isArray(result)) predictions.push(...result);
    } catch (error) {
      // Keep COCO/OWL detections usable if MobileNet classification fails.
    }
  }
  return translateScenePredictions(predictions);
}

function inferSceneContext(list) {
  const strong = list.filter(item => item.score >= .60);
  const classes = new Set(strong.map(item => sceneObjectClass(item.class)));
  const has = (...names) => names.some(name => classes.has(name));
  const [best, next] = lastSceneLabels;
  const subtype = lastAnalyzedRegions <= 1 && best?.subjectClass && has(best.subjectClass) && best.probability >= .45 &&
    best.probability - (next?.probability || 0) >= .15 ? best : null;
  const subjects = describeSceneSubjects(list, subtype);
  const capitalized = text => text ? text[0].toUpperCase() + text.slice(1) : '';
  const subjectTitle = capitalized(subjects);
  const evidence = row => `MobileNet nhận diện ${row.label} với độ tin cậy ${(row.probability * 100).toFixed(1)}%.`;
  if (lastAnalyzedRegions > 1) return { label: subjects ? `${subjectTitle} trong ${lastAnalyzedRegions} vùng` : `Đã quét ${lastAnalyzedRegions} vùng ảnh`,
    detail: 'Mỗi vùng được phân tích độc lập và các vật thể trùng nhau được hợp nhất.', kind: 'is-medium' };
  const cart = lastSceneLabels.find(row => row.en === 'oxcart' && row.probability >= .18);
  if (cart && has('cow')) {
    return { label: `Xe bò kéo cùng ${subjects}`, detail: evidence(cart), kind: 'is-medium' };
  }

  const places = lastSceneLabels.filter(row => row.place);
  const [place, alternative] = places;
  const supportedPlace = place && ((['seashore', 'beach'].includes(place.en) && has('surfboard')) ||
    (place.en === 'lakeside' && has('boat')) || (place.en === 'bedroom' && has('bed')) ||
    (place.en === 'kitchen' && has('refrigerator', 'oven', 'microwave')));
  if (place && (place.probability >= .32 || (supportedPlace && place.probability >= .18)) &&
      (!alternative || place.probability - alternative.probability >= .10)) {
    return { label: subjects ? `${subjectTitle} · ${capitalized(place.place)}` : capitalized(place.place),
      detail: evidence(place), kind: place.probability >= .60 ? 'is-high' : 'is-medium' };
  }

  // Require combinations of confirmed objects before suggesting a type of setting.
  let setting;
  if (has('traffic light', 'stop sign', 'parking meter') && has('car', 'bus', 'truck', 'motorcycle', 'bicycle')) {
    setting = 'Khu vực giao thông có biển báo hoặc đèn điều tiết';
  } else if (has('bed') && has('pillow', 'lamp')) {
    setting = 'Khu vực bố trí giường ngủ';
  } else if (has('refrigerator', 'oven', 'microwave') &&
      ['refrigerator', 'oven', 'microwave', 'toaster', 'sink'].filter(name => classes.has(name)).length >= 2) {
    setting = 'Khu vực có thiết bị nhà bếp';
  } else if (has('dining table') && has('bowl', 'cup', 'plate', 'fork', 'spoon', 'wine glass')) {
    setting = 'Khu vực bàn ăn';
  } else if (has('laptop', 'computer monitor') && has('keyboard', 'mouse')) {
    setting = 'Góc sử dụng máy tính';
  }
  if (setting) return { label: `${setting} · ${subjects}`, detail: 'Suy ra từ các vật thể có độ tin cậy từ 60% trở lên.', kind: 'is-medium' };

  if (subjects && lastBackground?.green) {
    const outside = lastBackground.lowerGreen && lastBackground.upperBlue && lastBackground.variedGreen;
    const detail = outside
      ? 'Vùng nền có các mảng xanh lá biến thiên ở phía dưới và xanh dương nhạt ở phía trên, gợi ý cảnh cây cỏ ngoài trời.'
      : 'Các điểm ảnh nằm ngoài khung nhận diện có nhiều màu xanh lá.';
    return { label: outside ? `${subjectTitle} trong khung cảnh giống bãi cỏ ngoài trời` : `${subjectTitle} với nền xanh lá`,
      detail: subtype ? `${evidence(subtype)} ${detail}` : detail, kind: 'is-medium' };
  }
  if (subjects) return { label: subjectTitle,
    detail: subtype ? `${evidence(subtype)} Địa điểm chụp chưa đủ dấu hiệu để xác định.` : 'Vùng ảnh chưa có đủ dấu hiệu để xác định địa điểm chụp.', kind: 'is-low' };
  if (best?.probability >= .45) return { label: capitalized(best.label), detail: evidence(best), kind: 'is-low' };
  return { label: 'Chưa xác định được bối cảnh', detail: 'Chưa có vật thể hoặc nhãn cảnh đủ rõ trong vùng ảnh đã chọn.', kind: 'is-low' };
}

function sceneObjectClass(className) {
  const name = String(className).toLowerCase().replace(/^openworld:(?:an? )?/, '');
  if (name === 'sofa') return 'couch';
  if (name === 'computer mouse') return 'mouse';
  return name;
}

function describeSceneSubjects(list, subtype) {
  const animals = new Set(['dog', 'cat', 'bird', 'cow', 'horse', 'sheep', 'elephant', 'bear', 'zebra', 'giraffe', 'rabbit', 'squirrel']);
  const groups = new Map();
  for (const item of list) {
    const key = sceneObjectClass(item.class);
    if (!groups.has(key)) groups.set(key, { key, name: predictionLabel(item), items: [] });
    groups.get(key).items.push(item);
  }
  const ordered = [...groups.values()].sort((a, b) => b.items.length - a.items.length || b.items[0].score - a.items[0].score);
  const phrases = ordered.slice(0, 3).map(group => {
      const count = group.items.length;
      const name = count === 1 && subtype?.subjectClass === group.key ? subtype.label : group.name;
      const colors = new Set(group.items.map(item => item.color?.name));
      const color = colors.size === 1 && group.items[0].color?.name ? ` màu ${group.items[0].color.name.toLowerCase()}` : '';
      return `${count} ${animals.has(group.key) ? 'con ' : ''}${name}${color}`;
    });
  const otherCount = ordered.slice(3).reduce((sum, group) => sum + group.items.length, 0);
  if (otherCount) phrases.push(`${otherCount} vật thể khác`);
  return phrases.length > 1 ? `${phrases.slice(0, -1).join(', ')} và ${phrases.at(-1)}` : phrases[0] || '';
}

function inspectSceneBackground(input, predictions) {
  const boxes = predictions.filter(item => item.score >= .60 && Array.isArray(item.bbox) &&
      item.bbox.length === 4 && item.bbox.every(Number.isFinite))
    .map(({ bbox: [x, y, w, h] }) => [x / input.width, y / input.height, (x + w) / input.width, (y + h) / input.height]);
  if (!boxes.length || input.width < 16 || input.height < 16) return null;
  // Sample only the visible space outside reliable object boxes at a small resolution.
  const sample = document.createElement('canvas');
  sample.width = sample.height = 64;
  try {
    const context = sample.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = false;
    context.drawImage(input, 0, 0, sample.width, sample.height);
    const { data, width, height } = context.getImageData(0, 0, sample.width, sample.height);
    let available = 0, green = 0, lowerPixels = 0, lowerGreen = 0, upperPixels = 0, upperBlue = 0;
    const greenTones = new Map();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const nx = (x + .5) / width, ny = (y + .5) / height;
        if (boxes.some(([left, top, right, bottom]) => nx >= left && nx <= right && ny >= top && ny <= bottom)) continue;
        const offset = (y * width + x) * 4;
        if (data[offset + 3] < 128) continue;
        const r = data[offset], g = data[offset + 1], b = data[offset + 2];
        const isGreen = g > 45 && g - r >= 10 && g - b >= 12;
        available++;
        if (isGreen) {
          green++;
          const tone = Math.floor(g / 15);
          greenTones.set(tone, (greenTones.get(tone) || 0) + 1);
        }
        if (ny >= .52) {
          lowerPixels++;
          if (isGreen) lowerGreen++;
        }
        if (ny <= .45) {
          upperPixels++;
          if (b >= 145 && g >= 100 && b - r >= 25 && b - g >= 8 && (b - r) / b < .65) upperBlue++;
        }
      }
    }
    const area = width * height;
    if (available < area * .10) return null;
    return {
      green: green >= available * .30 && green >= area * .06,
      lowerGreen: lowerPixels >= area * .04 && lowerGreen >= lowerPixels * .38,
      upperBlue: upperPixels >= area * .04 && upperBlue >= upperPixels * .30,
      variedGreen: [...greenTones.values()].filter(count => count >= green * .07).length >= 3
    };
  } catch {
    return null;
  } finally {
    sample.width = sample.height = 0;
  }
}

function setStatus(type, text, detail = '') {
  const status = $('status');
  status.className = 'status-banner alert alert-' + type;
  status.textContent = text;
  status.title = detail;
}
function updateSettingsSummary() {
  $('settingsSummary').textContent = getScanMode() === 'maximum' ? 'Vật thể nhỏ' : 'Cân bằng';
}

function setWorkflow(step) {
  document.querySelectorAll('.workflow-step').forEach((item, index) => {
    const isCurrent = index + 1 === step;
    item.classList.toggle('active', isCurrent);
    item.classList.toggle('complete', index + 1 < step);
    if (isCurrent) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function updateButtons() {
  $('fileInput').disabled = busy || cameraPending;
  $('btnCamera').disabled = busy || cameraPending;
  $('btnCapture').disabled = busy || !running || !video.videoWidth;
  const selectable = imageReady && !running && !busy && !cameraPending;
  stage.classList.toggle('is-selectable', selectable);
  stage.classList.toggle('is-busy', busy);
  $('btnFull').disabled = !selectable;
  $('btnClearRegion').disabled = !selectable || !regions.length;
  $('btnAnalyze').disabled = !selectable || !regions.length || !!dragStart;
  $('btnAnalyze').textContent = busy ? 'Đang phân tích…' : '✦ Phân tích ảnh';
  for (const id of recognitionOptions) $(id).disabled = busy;
  scanOptions.forEach(input => { input.disabled = busy; });
  $('overlayConfidenceControl').hidden = !imageReady;
  $('showConfidence').disabled = !selectable;
  updateSettingsSummary();
  const hasResult = imageReady && lastW > 0 && !busy;
  for (const id of ['objectSearch', 'groupFilter', 'genderFilter']) $(id).disabled = !hasResult;
  $('regionList').querySelectorAll('button').forEach(button => { button.disabled = !selectable; });
  $('btnSave').disabled = saving || !(me && hasResult);
  $('btnDownload').disabled = !hasResult;
  $('saveHint').textContent = me ? '' : 'Đăng nhập để lưu kết quả vào lịch sử.';
}

// Load only when requested. Shared promises prevent duplicate downloads within the page.
function loadScript(url) {
  if (!scriptPromises.has(url)) {
    const task = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = url; tag.async = true;
      let timeout = setTimeout(() => { tag.remove(); reject(new Error('Quá thời gian tải thư viện')); }, 45000);
      tag.onload = () => { clearTimeout(timeout); resolve(); };
      tag.onerror = () => { clearTimeout(timeout); tag.remove(); reject(new Error('Không tải được thư viện ' + url)); };
      document.head.appendChild(tag);
    });
    scriptPromises.set(url, task);
    task.catch(() => scriptPromises.delete(url));
  }
  return scriptPromises.get(url);
}
async function loadModel() {
  if (model) return model;
  if (!corePromise) {
    corePromise = (async () => {
      $('modelBadge').textContent = 'Đang tải COCO-SSD';
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0');
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3');
      try { await tf.setBackend('webgl'); } catch (e) { /* use default backend */ }
      await tf.ready();
      model = await cocoSsd.load({ base: 'mobilenet_v2' });
      $('modelBadge').textContent = 'COCO-SSD sẵn sàng';
      return model;
    })().catch(e => { corePromise = null; $('modelBadge').textContent = 'Mô hình chưa sẵn sàng'; throw e; });
  }
  return corePromise;
}
async function loadExtended() {
  if (!extendedPromise) extendedPromise = (async () => {
    const transformers = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6');
    openWorldDetector = await transformers.pipeline('zero-shot-object-detection','Xenova/owlvit-base-patch32',{dtype:'q8'});
  })().catch(e => { extendedPromise = null; throw e; });
  return extendedPromise;
}
async function loadClassifier() {
  if (!classifierPromise) classifierPromise = (async () => {
    await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1');
    imageClassifier = await mobilenet.load({version:2, alpha:1.0});
  })().catch(e => { classifierPromise = null; throw e; });
  return classifierPromise;
}

const LINEAR_SRGB = Float64Array.from({ length: 256 }, (_, value) => {
  const channel = value / 255;
  return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
});

// Oklab conversion from Björn Ottosson's reference implementation:
// https://bottosson.github.io/posts/oklab/
function rgbToOklab(r, g, b) {
  const red = LINEAR_SRGB[r], green = LINEAR_SRGB[g], blue = LINEAR_SRGB[b];
  const l = Math.cbrt(.4122214708 * red + .5363325363 * green + .0514459929 * blue);
  const m = Math.cbrt(.2119034982 * red + .6806995451 * green + .1073969566 * blue);
  const s = Math.cbrt(.0883024619 * red + .2817188376 * green + .6299787005 * blue);
  return [
    .2104542553 * l + .7936177850 * m - .0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .8086757660 * s
  ];
}

function pixelColorName(r, g, b, lab = rgbToOklab(r, g, b), vehicle = false) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const [lightness, a, blueYellow] = lab;
  const chroma = Math.hypot(a, blueYellow);
  const coolTint = blueYellow < -.006 && a < .025;
  const neutralLimit = coolTint ? (vehicle ? .057 : .045) : (vehicle ? .035 : .028);
  if (lightness < .21) return 'Đen';
  if (vehicle && lightness >= .84 && blueYellow >= .017 && Math.abs(a) < .035 && r >= b && g >= b) return 'Kem';
  if (chroma <= neutralLimit || delta === 0) {
    if (lightness >= .89) return 'Trắng';
    return lightness < .32 ? 'Đen' : 'Xám';
  }
  const saturation = delta / max;

  let hue;
  if (max === r) hue = 60 * (g - b) / delta;
  else if (max === g) hue = 60 * (2 + (b - r) / delta);
  else hue = 60 * (4 + (r - g) / delta);
  if (hue < 0) hue += 360;
  const rgbLightness = (max + min) / 510;
  if (hue >= 25 && hue < 67 && lightness >= .84 && saturation < .36) return 'Kem';
  if (hue >= 12 && hue < 58) {
    if (max >= 190 && saturation < .35 && rgbLightness >= .60) return 'Be';
    if (hue < 50 && (max < 170 || (max < 218 && saturation < .65) ||
        (rgbLightness < .60 && saturation < .48))) return 'Nâu';
    return hue < 43 ? 'Cam' : 'Vàng';
  }
  if (hue < 12 || hue >= 348) return rgbLightness > .64 ? 'Hồng' : 'Đỏ';
  if (hue < 67) return 'Vàng';
  if (hue < 165) return 'Xanh lá';
  if (hue < 195) return 'Xanh ngọc';
  if (hue < 260) return 'Xanh dương';
  if (hue < 310) return 'Tím';
  return rgbLightness > .42 ? 'Hồng' : 'Tím';
}

function colorDistanceSquared(first, second) {
  return (first[0] - second[0]) ** 2 + (first[1] - second[1]) ** 2 + (first[2] - second[2]) ** 2;
}

function backgroundColorMask(labs, width, height, bounds, edgeTolerance = .06, includeInterior = false) {
  const [left, top, right, bottom] = bounds;
  const boxWidth = right - left, boxHeight = bottom - top;
  const outside = (x, y) => x < left || x >= right || y < top || y >= bottom;
  const exterior = [], corners = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const lab = labs[y * width + x];
      if (!lab) continue;
      if (outside(x, y)) exterior.push(lab);
      else if ((x - left < boxWidth * .12 || right - 1 - x < boxWidth * .12) &&
          (y - top < boxHeight * .12 || bottom - 1 - y < boxHeight * .12)) corners.push(lab);
    }
  }
  const hasExterior = exterior.length >= Math.max(12, width * height * .035);
  const reference = hasExterior ? exterior : corners;
  const bins = new Map();
  for (const lab of reference) {
    const key = [Math.floor(lab[0] / .08), Math.floor(lab[1] / .035), Math.floor(lab[2] / .035)].join(',');
    if (!bins.has(key)) bins.set(key, { count: 0, sum: [0, 0, 0] });
    const bin = bins.get(key);
    bin.count++;
    bin.sum[0] += lab[0]; bin.sum[1] += lab[1]; bin.sum[2] += lab[2];
  }
  const palette = [...bins.values()].filter(bin => bin.count >= Math.max(3, reference.length * .035))
    .sort((a, b) => b.count - a.count).slice(0, 8).map(bin => bin.sum.map(value => value / bin.count));
  const mask = new Uint8Array(labs.length);
  if (!palette.length) return mask;

  // Mark only similar colors connected to the outside of the detection box.
  const matches = new Uint8Array(labs.length);
  const tolerance = .06 ** 2;
  const edgeDistance = edgeTolerance ** 2;
  const queue = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x, lab = labs[index];
      if (!lab || !palette.some(color => colorDistanceSquared(lab, color) <= tolerance)) continue;
      matches[index] = 1;
      const atEdge = x === left || x === right - 1 || y === top || y === bottom - 1;
      if ((hasExterior && outside(x, y)) || (!hasExterior && atEdge)) {
        mask[index] = 1;
        queue.push(index);
      }
    }
  }
  // The open frame and spokes of a bicycle expose background even inside the box.
  if (includeInterior) return matches;
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const index = queue[cursor], x = index % width, y = Math.floor(index / width);
    const neighbours = [];
    if (x > 0) neighbours.push(index - 1);
    if (x + 1 < width) neighbours.push(index + 1);
    if (y > 0) neighbours.push(index - width);
    if (y + 1 < height) neighbours.push(index + width);
    for (const neighbour of neighbours) {
      if (matches[neighbour] && !mask[neighbour] && colorDistanceSquared(labs[index], labs[neighbour]) <= edgeDistance) {
        mask[neighbour] = 1;
        queue.push(neighbour);
      }
    }
  }
  return mask;
}

function vehiclePaintProfile(className) {
  const name = sceneObjectClass(className);
  if (['car', 'truck', 'bus', 'train'].includes(name)) return 'cabin';
  if (name === 'motorcycle') return 'motorcycle';
  if (name === 'bicycle') return 'cycle';
  if (['boat', 'airplane'].includes(name)) return 'other';
  return null;
}

function vehiclePaintWeight(labs, x, y, width, bounds, profile, name) {
  const [left, top, right, bottom] = bounds;
  const index = y * width + x;
  const nx = (x - left + .5) / (right - left), ny = (y - top + .5) / (bottom - top);
  const horizontal = 1 - Math.abs(2 * nx - 1);
  const bodyCenter = profile === 'motorcycle' ? .42 : profile === 'other' ? .52 : profile === 'cycle' ? .55 : .60;
  const vertical = Math.max(0, 1 - Math.abs(ny - bodyCenter) / .43);
  let weight = .065 + (.24 + .76 * horizontal) * vertical;

  if (profile === 'cabin') {
    // Prefer doors, hood and panels over windscreens, grilles and wheels.
    if (ny < .34 || ny > .81) weight *= .38;
    if (name === 'Đen' && (ny < .43 || ny > .75)) weight *= .60;
  } else if (profile === 'cycle' || profile === 'motorcycle') {
    // Frames and fairings usually sit above and between the wheels.
    if (ny > .60 && Math.abs(nx - .5) > .20) weight *= .22;
    if (name === 'Đen' && (ny < .28 || ny > .66 || Math.abs(nx - .5) > .30)) weight *= .45;
    if (name !== 'Đen' && ny >= .25 && ny <= .75 && Math.abs(nx - .5) < .31) weight *= 1.35;
    // The engine and exhaust dominate the lower half of an exposed motorcycle.
    if (profile === 'motorcycle' && ny > .55 && (name === 'Xám' || name === 'Đen')) weight *= .40;
  }

  // Flat, consistent areas are more likely to be paint than chrome or textured trim.
  const lab = labs[index];
  const neighbours = [];
  if (x > left) neighbours.push(labs[index - 1]);
  if (x + 1 < right) neighbours.push(labs[index + 1]);
  if (y > top) neighbours.push(labs[index - width]);
  if (y + 1 < bottom) neighbours.push(labs[index + width]);
  const similar = neighbours.filter(other => other && colorDistanceSquared(lab, other) < .075 ** 2).length;
  weight *= .55 + .45 * similar / Math.max(1, neighbours.length);

  // Colored paint is often a thin part of motorcycles and bicycles.
  const chroma = Math.hypot(lab[1], lab[2]);
  const neutral = name === 'Đen' || name === 'Xám' || name === 'Trắng';
  if (!neutral && chroma >= .065 && ny >= .28 && ny <= .82) weight *= (profile === 'cycle' || profile === 'motorcycle') ? 1.55 : 1.18;
  return weight;
}

function motorcyclePanelColor(data, labs, width, height, bounds) {
  const [left, top, right, bottom] = bounds;
  const boxWidth = right - left, boxHeight = bottom - top;
  const area = boxWidth * boxHeight;
  const background = backgroundColorMask(labs, width, height, bounds, .027, true);
  const names = new Array(labs.length);
  const isMainPanel = (x, y) => {
    const nx = (x - left + .5) / boxWidth, ny = (y - top + .5) / boxHeight;
    return nx >= .18 && nx <= .82 && ny >= .16 && ny <= .57;
  };

  // Find coherent colored paint areas, allowing paint to occupy less of the box than the bare engine.
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = y * width + x, lab = labs[index];
      const nx = (x - left + .5) / boxWidth, ny = (y - top + .5) / boxHeight;
      if (!lab || background[index] || nx < .08 || nx > .92 || ny < .13 || ny > .76 ||
          Math.hypot(lab[1], lab[2]) < .070) continue;
      const offset = index * 4;
      const r = data[offset], g = data[offset + 1], b = data[offset + 2];
      let name = pixelColorName(r, g, b, lab, true);
      // Bright highlights on red paint can look pink even when the underlying paint is red.
      if (name === 'Hồng' && r > g && r > b && Math.min(r - g, r - b) > r * .30 &&
          Math.abs(g - b) <= .20 * (r - Math.min(g, b))) name = 'Đỏ';
      if (!['Đen', 'Xám', 'Trắng', 'Kem', 'Be'].includes(name)) names[index] = name;
    }
  }

  const colors = new Map();
  const minComponent = Math.max(5, Math.ceil(area * .004));
  for (let start = 0; start < names.length; start++) {
    const name = names[start];
    if (!name) continue;
    const component = [start];
    names[start] = null;
    let mainPixels = 0;
    const rgb = [0, 0, 0];
    for (let cursor = 0; cursor < component.length; cursor++) {
      const index = component[cursor], x = index % width, y = Math.floor(index / width);
      if (isMainPanel(x, y)) mainPixels++;
      for (let channel = 0; channel < 3; channel++) rgb[channel] += data[index * 4 + channel];
      const neighbours = [];
      if (x > left) neighbours.push(index - 1);
      if (x + 1 < right) neighbours.push(index + 1);
      if (y > top) neighbours.push(index - width);
      if (y + 1 < bottom) neighbours.push(index + width);
      for (const neighbour of neighbours) {
        if (names[neighbour] !== name) continue;
        component.push(neighbour);
        names[neighbour] = null;
      }
    }
    if (component.length < minComponent) continue;
    if (!colors.has(name)) colors.set(name, { name, count: 0, mainPixels: 0, largestMain: 0, rgb: [0, 0, 0] });
    const color = colors.get(name);
    color.count += component.length;
    color.mainPixels += mainPixels;
    color.largestMain = Math.max(color.largestMain, mainPixels);
    rgb.forEach((value, channel) => { color.rgb[channel] += value; });
  }

  // Require a substantial panel in the middle/upper body, so small lights, decals and rim stripes cannot override the paint.
  const candidates = [...colors.values()]
    .filter(color => color.count >= Math.max(12, area * .023) && color.largestMain >= Math.max(8, area * .010))
    .sort((a, b) => (b.mainPixels * 2 + b.count) - (a.mainPixels * 2 + a.count));
  const winner = candidates[0];
  if (!winner) return null;
  const hex = '#' + winner.rgb.map(value => Math.round(value / winner.count).toString(16).padStart(2, '0')).join('');
  return { name: winner.name, hex };
}

function dominantObjectColor(imageData, className = '', bounds = null) {
  const { data, width, height } = imageData;
  const box = bounds || [0, 0, width, height];
  const [left, top, right, bottom] = box;
  const boxWidth = right - left, boxHeight = bottom - top;
  const labs = Array.from({ length: width * height }, (_, index) => {
    const offset = index * 4;
    return data[offset + 3] >= 128 ? rgbToOklab(data[offset], data[offset + 1], data[offset + 2]) : null;
  });
  const vehicle = vehiclePaintProfile(className);
  if (vehicle === 'motorcycle') {
    const paint = motorcyclePanelColor(data, labs, width, height, box);
    if (paint) return paint;
  }
  const bicycle = sceneObjectClass(className) === 'bicycle';
  const background = backgroundColorMask(labs, width, height, box, vehicle ? .027 : .06, bicycle);
  const colors = new Map();
  let totalWeight = 0;
  let maskedWeight = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = y * width + x;
      if (!labs[index]) continue;
      const offset = index * 4;
      const r = data[offset], g = data[offset + 1], b = data[offset + 2];
      const name = pixelColorName(r, g, b, labs[index], !!vehicle);
      const nx = (x - left + .5) / boxWidth, ny = (y - top + .5) / boxHeight;
      const horizontal = 1 - Math.abs(2 * nx - 1);
      const vertical = 1 - Math.abs(2 * ny - 1);
      const weight = vehicle ? vehiclePaintWeight(labs, x, y, width, box, vehicle, name) : .15 + horizontal * vertical;
      if (!colors.has(name)) colors.set(name, { name, weight: 0, backgroundWeight: 0, rgb: [0, 0, 0], backgroundRgb: [0, 0, 0] });
      const color = colors.get(name);
      color.weight += weight;
      color.rgb[0] += r * weight;
      color.rgb[1] += g * weight;
      color.rgb[2] += b * weight;
      totalWeight += weight;
      if (background[index]) {
        color.backgroundWeight += weight;
        color.backgroundRgb[0] += r * weight;
        color.backgroundRgb[1] += g * weight;
        color.backgroundRgb[2] += b * weight;
        maskedWeight += weight;
      }
    }
  }
  if (!totalWeight) return null;

  // Retain some weight even if the object and its background share a color.
  const maskedFraction = maskedWeight / totalWeight;
  if (bicycle && maskedFraction >= .96) return null;
  const penalty = bicycle ? .95 : maskedFraction > .72 ? .35 : vehicle ? .86 : .68;
  let best;
  let bestScore = 0;
  let nextScore = 0;
  let effectiveTotal = 0;
  for (const color of colors.values()) {
    const score = color.weight - penalty * color.backgroundWeight;
    effectiveTotal += score;
    if (score > bestScore) {
      nextScore = bestScore;
      best = color;
      bestScore = score;
    } else if (score > nextScore) {
      nextScore = score;
    }
  }
  if (!best || bestScore / effectiveTotal < .20) return null;
  if (vehicle && bestScore / effectiveTotal < .32 && nextScore >= bestScore * .90) return null;
  const hex = '#' + best.rgb.map((channel, i) =>
    Math.round((channel - penalty * best.backgroundRgb[i]) / bestScore).toString(16).padStart(2, '0')).join('');
  return { name: best.name, hex };
}

function estimateObjectColor(input, prediction, sample, region = null) {
  if (!canDescribeColor(prediction.class) || !Array.isArray(prediction.bbox) ||
      prediction.bbox.length !== 4 || !prediction.bbox.every(Number.isFinite)) return null;
  const [x, y, w, h] = prediction.bbox;
  const limit = region || { x: 0, y: 0, w: input.naturalWidth || input.width, h: input.naturalHeight || input.height };
  const left = Math.max(limit.x, x), top = Math.max(limit.y, y);
  const width = Math.min(limit.x + limit.w, x + w) - left;
  const height = Math.min(limit.y + limit.h, y + h) - top;
  if (width < 2 || height < 2) return null;
  const vehicle = vehiclePaintProfile(prediction.class);
  const margin = vehicle ? .14 : .10;
  const cropLeft = Math.max(limit.x, left - width * margin);
  const cropTop = Math.max(limit.y, top - height * margin);
  const cropWidth = Math.min(limit.x + limit.w, left + width * (1 + margin)) - cropLeft;
  const cropHeight = Math.min(limit.y + limit.h, top + height * (1 + margin)) - cropTop;
  const scale = Math.min(1, 120 / Math.max(cropWidth, cropHeight));
  sample.width = vehicle ? Math.max(1, Math.round(cropWidth * scale)) : Math.min(80, Math.round(cropWidth));
  sample.height = vehicle ? Math.max(1, Math.round(cropHeight * scale)) : Math.min(80, Math.round(cropHeight));
  try {
    const context = sample.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = false;
    context.drawImage(input, cropLeft, cropTop, cropWidth, cropHeight, 0, 0, sample.width, sample.height);
    const scaleX = sample.width / cropWidth, scaleY = sample.height / cropHeight;
    const bounds = [Math.floor((left - cropLeft) * scaleX), Math.floor((top - cropTop) * scaleY),
      Math.min(sample.width, Math.ceil((left + width - cropLeft) * scaleX)),
      Math.min(sample.height, Math.ceil((top + height - cropTop) * scaleY))];
    return dominantObjectColor(context.getImageData(0, 0, sample.width, sample.height), prediction.class, bounds);
  } catch {
    return null;
  }
}

// The overlay uses a bounded buffer. Coordinates remain in the original image space.
function drawResults(predictions, width, height) {
  const scale = Math.min(1, 2048 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  const fontSize = Math.max(14, Math.round(width / 55));
  ctx.lineWidth = Math.max(2, width / 300);
  ctx.font = fontSize + 'px Arial';
  const showConfidence = $('showConfidence').checked;
  for (const item of predictions) {
    const [x, y, w, h] = item.bbox;
    ctx.strokeStyle = item.source === 'owl' ? '#c47643' : '#1a8775';
    ctx.strokeRect(x, y, w, h);
    const identifier = isPersonClass(item.class) ? ' #' + (item.objectId + 1) : '';
    const confidence = showConfidence ? ' ' + (item.score * 100).toFixed(1) + '%' : '';
    const text = predictionLabel(item) + identifier + confidence;
    const labelWidth = Math.min(width, ctx.measureText(text).width + 8);
    const left = Math.min(x, width - labelWidth);
    const top = Math.max(0, y - fontSize - 6);
    ctx.fillStyle = item.source === 'owl' ? '#884823' : '#146b64';
    ctx.fillRect(left, top, labelWidth, fontSize + 6);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, left + 4, top + fontSize, Math.max(1, labelWidth - 8));
  }
  return predictions;
}

function searchKey(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}

function updateGroupFilter(list) {
  const select = $('groupFilter');
  const current = select.value;
  const groups = new Set(list.map(item => objectGroup(item.class)));
  const options = Object.entries(OBJECT_GROUP_NAMES)
    .filter(([key]) => groups.has(key))
    .map(([key, label]) => new Option(label, key));
  select.replaceChildren(new Option('Tất cả nhóm', 'all'), ...options);
  select.value = groups.has(current) ? current : 'all';
  if (select.value !== 'person') $('genderFilter').value = 'all';
}

function filterDetectedObjects(list) {
  const query = searchKey($('objectSearch').value);
  const group = $('groupFilter').value;
  const gender = group === 'person' ? $('genderFilter').value : 'all';
  return list.filter(item => {
    const category = objectGroup(item.class);
    if (group !== 'all' && category !== group) return false;
    if (gender !== 'all' && (!isPersonClass(item.class) || (item.gender || 'unknown') !== gender)) return false;
    const name = predictionLabel(item) + (isPersonClass(item.class) ? ' #' + (item.objectId + 1) : '');
    return !query || searchKey([name, item.class, OBJECT_GROUP_NAMES[category], item.color?.name,
      item.gender || (isPersonClass(item.class) ? 'Chưa xác nhận' : ''), `Vùng ${item.regionIndex + 1}`].join(' ')).includes(query);
  });
}

function renderGender(item) {
  if (!isPersonClass(item.class)) return '<span class="gender-empty">—</span>';
  return `<select class="form-select result-gender" data-gender-id="${item.objectId}" aria-label="Giới tính do người dùng xác nhận cho người ${item.objectId + 1}">
    <option value="">Chưa xác nhận</option>${['Nam', 'Nữ', 'Khác'].map(value =>
    `<option value="${value}"${item.gender === value ? ' selected' : ''}>${value}</option>`).join('')}</select>`;
}

function showTable(list, all = list) {
  const showGender = all.some(item => isPersonClass(item.class));
  $('genderColumn').hidden = !showGender;
  $('genderFilter').hidden = $('groupFilter').value !== 'person';
  const columns = showGender ? 4 : 3;
  $('resultBody').innerHTML = list.length ? list.map(p =>
    `<tr><td><span class="object-tag">${esc(predictionLabel(p))}</span><small class="result-object-meta">${OBJECT_GROUP_NAMES[objectGroup(p.class)]}${isPersonClass(p.class) ? ` #${p.objectId + 1}` : ''}${lastAnalyzedRegions > 1 ? ` · Vùng ${p.regionIndex + 1}` : ''}</small></td><td><span class="confidence-pill">
      <span class="confidence-track"><span style="width:${Math.round(p.score * 100)}%"></span></span>
      ${(p.score * 100).toFixed(1)}%</span></td><td>${renderObjectColor(p.class, p.color)}</td>${showGender ? `<td>${renderGender(p)}</td>` : ''}</tr>`).join('')
    : `<tr class="empty-row"><td colspan="${columns}"><span class="empty-state-icon">⌕</span><br>${all.length ? 'Không tìm thấy vật thể theo bộ lọc' : 'Không phát hiện đối tượng phù hợp'}<br><small>${all.length ? 'Thử đổi nhóm hoặc từ khóa tìm kiếm' : 'Thử chọn vùng ảnh khác hoặc ảnh rõ hơn'}</small></td></tr>`;
  const count = new Map();
  all.forEach(p => count.set(p.class, (count.get(p.class) || 0) + 1));
  const text = [...count].map(([k, v]) => `${predictionLabel(k)}: ${v}`).join(' | ');
  const sceneContext = inferSceneContext(all);
  const contextText = all.length || lastSceneLabels.length ? ` Bối cảnh gợi ý: ${sceneContext.label}.` : '';
  $('resultCount').textContent = list.length;
  $('metricObjects').textContent = all.length || '0';
  $('filterCount').textContent = list.length !== all.length ? `Hiển thị ${list.length}/${all.length} đối tượng` : '';
  $('summary').textContent = all.length
    ? `Tổng cộng ${all.length} đối tượng · ${text}.${contextText}`
    : `Chưa tìm thấy đối tượng phù hợp trong vùng đã chọn.${contextText}`;
  updateInsights(all);
}

function renderSceneClassification(list = []) {
  const context = inferSceneContext(list);
  const contextCard = `
    <div class="scene-context-card" data-confidence="${context.kind}">
      <div class="scene-context-heading"><strong>Bối cảnh gợi ý</strong></div>
      <h4>${esc(context.label)}</h4>
      <p>${esc(context.detail)}</p>
    </div>`;
  if (!lastSceneLabels.length) {
    const message = !$('sceneModel').checked
      ? 'Bật Gợi ý nội dung vùng ảnh trong Tùy chỉnh rồi phân tích lại để dùng MobileNet.'
      : 'Chưa có kết quả phân loại từ MobileNet.';
    return `<section class="scene-classification">
      <div class="scene-classification-heading"><h4>Gợi ý nội dung ảnh</h4></div>
      <p class="scene-classification-note">Kết quả phân loại vùng ảnh.</p>
      ${contextCard}
      <div class="scene-classification-empty">${message}</div>
    </section>`;
  }
  const bestScore = lastSceneLabels[0].probability;
  const visibleLabels = lastSceneLabels.filter(item => item.probability >= Math.max(.10, bestScore * .18)).slice(0, 3);
  return `<section class="scene-classification">
    <div class="scene-classification-heading"><h4>Gợi ý nội dung ảnh</h4></div>
    <p class="scene-classification-note">Nhãn phân loại trong vùng ảnh đã chọn.</p>
    ${contextCard}
    <div class="scene-predictions">${visibleLabels.map((item, index) =>
      `<div class="scene-prediction"><span class="scene-rank">${String(index + 1).padStart(2, '0')}</span>
        <strong>${esc(item.label)}</strong><span class="scene-score">${(item.probability * 100).toFixed(1)}%</span></div>`
    ).join('') || '<div class="scene-classification-empty">Chưa có nhãn phân loại đủ rõ.</div>'}</div>
  </section>`;
}

function updateInsights(list) {
  if (!list.length) {
    $('analysisContent').innerHTML = `${renderSceneClassification(list)}
      <div class="analysis-empty"><span>◌</span><strong>Chưa có đối tượng phù hợp</strong><small>Thử chọn một vùng khác hoặc một hình ảnh rõ nét hơn.</small></div>`;
    $('mindmapContent').innerHTML = '<div class="analysis-empty"><span>✧</span><strong>Chưa có sơ đồ</strong><small>Kết quả phân tích sẽ tạo chủ đề trung tâm và các nhánh đối tượng.</small></div>';
    return;
  }
  const grouped = {};
  list.forEach(item => {
    if (!grouped[item.class]) grouped[item.class] = { count: 0, score: 0 };
    grouped[item.class].count++;
    grouped[item.class].score += item.score;
  });
  const groups = Object.entries(grouped).sort((a, b) => b[1].count - a[1].count || b[1].score - a[1].score);
  const average = list.reduce((sum, item) => sum + item.score, 0) / list.length;
  const [mainClass, mainGroup] = groups[0];
  const lowConfidence = list.filter(item => item.score < .6).length;
  const regionCounts = {};
  list.forEach(item => {
    if (!Array.isArray(item.bbox) || item.bbox.length !== 4 || !lastW || !lastH) return;
    const [x, y, width, height] = item.bbox;
    const centerX = (x + width / 2) / lastW;
    const centerY = (y + height / 2) / lastH;
    const horizontal = centerX < 1 / 3 ? 'trái' : centerX > 2 / 3 ? 'phải' : '';
    const vertical = centerY < 1 / 3 ? 'trên' : centerY > 2 / 3 ? 'dưới' : '';
    const region = [vertical, horizontal].filter(Boolean).join(' ') || 'trung tâm';
    regionCounts[region] = (regionCounts[region] || 0) + 1;
  });
  const leadingRegion = Object.entries(regionCounts).sort((a, b) => b[1] - a[1])[0];
  const leadingLocation = leadingRegion
    ? `${leadingRegion[0]} · ${leadingRegion[1]}/${list.length} đối tượng`
    : 'Chưa xác định';
  const dominantShare = Math.round(mainGroup.count / list.length * 100);
  $('analysisContent').innerHTML = `
    <section class="insight-summary">
      <div class="insight-summary-heading"><span>TÓM TẮT NHẬN DIỆN</span><span>${groups.length} nhóm</span></div>
      <p>Nhóm nổi bật: <strong>${esc(predictionLabel(mainClass))}</strong>
        <span>${mainGroup.count} vật thể · ${dominantShare}% kết quả</span></p>
      <div class="insight-summary-details">
        <div><small>Vị trí thường gặp</small><strong>${leadingLocation}</strong></div>
        <div><small>Kết quả cần xem lại</small><strong>${lowConfidence ? `${lowConfidence} dưới 60%` : 'Không có'}</strong></div>
      </div>
    </section>
    <div class="insight-grid">
      <div class="insight-box"><span>Đối tượng phát hiện</span><strong>${list.length}</strong></div>
      <div class="insight-box"><span>Nhóm nhận diện</span><strong>${groups.length}</strong></div>
      <div class="insight-box"><span>Độ tin cậy trung bình</span><strong>${(average * 100).toFixed(1)}%</strong></div>
      <div class="insight-box ${lowConfidence ? 'needs-review' : ''}"><span>Cần xem lại (&lt;60%)</span><strong>${lowConfidence}</strong></div>
    </div>
    ${renderSceneClassification(list)}
    <div class="insight-list-title"><strong>Phân bố vật thể</strong><span>Sắp xếp theo số lượng</span></div>
    <div class="insight-groups">${groups.map(([name, data]) => {
      const share = Math.round(data.count / list.length * 100);
      const confidence = (data.score / data.count * 100).toFixed(1);
      return `<article class="insight-item">
        <div class="insight-item-heading"><strong>${esc(predictionLabel(name))}</strong>
          <span>${data.count} vật thể · ${share}%</span></div>
        <div class="insight-distribution" aria-label="Chiếm ${share}% số vật thể"><span style="width:${share}%"></span></div>
        <small>Độ tin cậy trung bình ${confidence}%</small>
      </article>`;
    }).join('')}</div>`;
  const mindmapGroups = groups.slice(0, 8);
  const otherGroups = groups.slice(8);
  const otherCount = otherGroups.reduce((sum, [, data]) => sum + data.count, 0);
  $('mindmapContent').innerHTML = `
    <div class="mindmap-graph">
      <div class="mindmap-root">
        <span class="mindmap-root-icon">✦</span>
        <small>ẢNH PHÂN TÍCH</small>
        <strong>${list.length} đối tượng</strong>
        <span>${groups.length} nhóm nhận diện</span>
      </div>
      <div class="mindmap-branches" aria-label="Các nhóm đối tượng, xếp theo số lượng">
        ${mindmapGroups.map(([name, data], index) => {
          const confidence = Math.round(data.score / data.count * 100);
          return `<article class="mindmap-node" style="animation-delay:${index * 45}ms">
            <span class="mindmap-index">${String(index + 1).padStart(2, '0')}</span>
            <div class="mindmap-node-copy"><strong>${esc(predictionLabel(name))}</strong>
              <span>${data.count} đối tượng · Tin cậy TB ${confidence}%</span></div>
            <div class="mindmap-meter" aria-label="Độ tin cậy trung bình ${confidence}%"><span style="width:${confidence}%"></span></div>
          </article>`;
        }).join('')}
        ${otherGroups.length ? `<div class="mindmap-other"><strong>+${otherGroups.length} nhóm khác</strong><span>${otherCount} đối tượng</span></div>` : ''}
      </div>
    </div>`;
}

function refresh() {
  const visible = filterDetectedObjects(lastFiltered);
  drawResults(visible, lastW, lastH);
  showTable(visible, lastFiltered);
}

function resetStage() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  $('resultBody').innerHTML = '<tr class="empty-row"><td colspan="3"><span class="empty-state-icon">⌕</span><br>Đang chờ kết quả nhận diện<br><small>Khoanh vùng và bấm Phân tích ảnh</small></td></tr>';
  $('summary').textContent = '';
  $('resultCount').textContent = '0';
  $('metricObjects').textContent = '—';
  $('ms').textContent = '0';
  lastSceneLabels = []; lastBackground = null; lastMs = 0; lastAnalyzedRegions = 0;
  $('objectSearch').value = '';
  updateGroupFilter([]);
  $('genderFilter').value = 'all';
  $('genderFilter').hidden = true;
  $('genderColumn').hidden = true;
  $('filterCount').textContent = '';
  $('metricSource').textContent = '—';
  $('imageDimensions').textContent = '';
  $('resultState').textContent = 'Chưa phân tích';
  $('resultState').className = 'result-state';
  updateInsights([]);
  lastFiltered = []; lastW = 0; lastH = 0;
  setWorkflow(1);
  updateButtons();
}

$('objectSearch').addEventListener('input', () => { if (lastW && !busy) refresh(); });
$('groupFilter').addEventListener('change', () => {
  if ($('groupFilter').value !== 'person') $('genderFilter').value = 'all';
  if (lastW && !busy) refresh();
});
$('genderFilter').addEventListener('change', () => { if (lastW && !busy) refresh(); });
$('showConfidence').addEventListener('change', () => {
  if (lastW && !busy) drawResults(filterDetectedObjects(lastFiltered), lastW, lastH);
});
$('resultBody').addEventListener('change', event => {
  const id = event.target.dataset.genderId;
  if (id == null || busy) return;
  const item = lastFiltered.find(prediction => prediction.objectId === Number(id));
  if (!item || !isPersonClass(item.class)) return;
  item.gender = ['Nam', 'Nữ', 'Khác'].includes(event.target.value) ? event.target.value : null;
  if ($('genderFilter').value !== 'all' || $('objectSearch').value) refresh();
});

// ---------- Select an image and draw a region in original-image coordinates ----------
function syncOverlay() {
  if (!imageReady || img.classList.contains('d-none')) return;
  const r = img.getBoundingClientRect(), st = stage.getBoundingClientRect();
  Object.assign(canvas.style, {left: `${r.left-st.left-stage.clientLeft}px`, top: `${r.top-st.top-stage.clientTop}px`, width: `${r.width}px`, height: `${r.height}px`});
  paintRegion();
}
function paintRegion() {
  const layer = $('roiBox');
  const visible = imageReady ? [...regions, ...(draftRegion ? [draftRegion] : [])] : [];
  layer.hidden = !visible.length;
  layer.replaceChildren();
  if (!visible.length) {
    $('regionLabel').textContent = 'Chưa chọn vùng';
    return;
  }
  const r = img.getBoundingClientRect(), st = stage.getBoundingClientRect();
  const sx = r.width / img.naturalWidth, sy = r.height / img.naturalHeight;
  visible.forEach((region, index) => {
    const box = document.createElement('div');
    box.className = 'roi-box' + (region === draftRegion ? ' is-draft' : '');
    Object.assign(box.style, {
      left: `${r.left-st.left-stage.clientLeft+region.x*sx}px`,
      top: `${r.top-st.top-stage.clientTop+region.y*sy}px`,
      width: `${region.w*sx}px`, height: `${region.h*sy}px`
    });
    const number = document.createElement('span');
    number.className = 'roi-number';
    number.textContent = (region === draftRegion ? regions.length + 1 : index + 1);
    box.append(number);
    layer.append(box);
  });
  $('regionLabel').textContent = regions.length === 1
    ? `1 vùng · ${regions[0].w} × ${regions[0].h} px`
    : `${regions.length} vùng đã chọn`;
}

function renderRegionList() {
  $('regionList').innerHTML = regions.map((region, index) =>
    `<span class="region-chip"><strong>Vùng ${index + 1}</strong> ${region.w} × ${region.h} px<button type="button" data-remove-region="${index}" aria-label="Xóa vùng ${index + 1}">×</button></span>`
  ).join('');
}

function pointFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  return { x: Math.max(0, Math.min(img.naturalWidth, (e.clientX - r.left) * img.naturalWidth / r.width)),
    y: Math.max(0, Math.min(img.naturalHeight, (e.clientY - r.top) * img.naturalHeight / r.height)) };
}

function clearResultsForRegion() {
  resetStage();
  if (imageReady) {
    $('imageDimensions').textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
    $('metricSource').textContent = mode === 'camera' ? 'Camera' : 'Tệp ảnh';
    setWorkflow(2);
  }
}

function setRegions(next) {
  regions = next;
  draftRegion = null;
  clearResultsForRegion();
  paintRegion();
  renderRegionList();
  setStatus('info', regions.length ? 'Đã chọn vùng ảnh.' : 'Hãy khoanh vùng cần phân tích.');
  $('captureHint').textContent = regions.length
    ? 'Kéo thêm để chọn vùng khác hoặc bấm Phân tích ảnh.'
    : 'Kéo trên ảnh để khoanh vùng, hoặc chọn Toàn ảnh.';
  updateButtons();
}

function chooseRegion(region) {
  setRegions(region ? [region] : []);
}

function dragBounds(point) {
  return { x: Math.min(point.x, dragStart.x), y: Math.min(point.y, dragStart.y),
    w: Math.abs(point.x - dragStart.x), h: Math.abs(point.y - dragStart.y) };
}

canvas.addEventListener('pointerdown', e => {
  if (!imageReady || busy || running || dragStart || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault();
  dragPointer = e.pointerId;
  dragStart = pointFromEvent(e);
  draftRegion = dragBounds(dragStart);
  canvas.setPointerCapture(e.pointerId);
  paintRegion();
  updateButtons();
});
canvas.addEventListener('pointermove', e => {
  if (!dragStart || e.pointerId !== dragPointer) return;
  draftRegion = dragBounds(pointFromEvent(e));
  paintRegion();
});
function finishDrag(e, cancel = false) {
  if (!dragStart || e.pointerId !== dragPointer) return;
  const draft = cancel ? null : dragBounds(pointFromEvent(e));
  dragStart = null; dragPointer = null; draftRegion = null;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  if (!draft || draft.w < 8 || draft.h < 8) {
    paintRegion(); updateButtons(); return;
  }
  const x = Math.floor(draft.x), y = Math.floor(draft.y);
  const region = { x, y, w: Math.min(img.naturalWidth - x, Math.ceil(draft.x + draft.w) - x),
    h: Math.min(img.naturalHeight - y, Math.ceil(draft.y + draft.h) - y) };
  const previous = regions.length === 1 && regions[0].x === 0 && regions[0].y === 0 &&
    regions[0].w === img.naturalWidth && regions[0].h === img.naturalHeight ? [] : regions;
  if (previous.some(item => boxIoU([item.x, item.y, item.w, item.h], [region.x, region.y, region.w, region.h]) > .98)) {
    paintRegion(); updateButtons(); return;
  }
  setRegions([...previous, region]);
}
canvas.addEventListener('pointerup', e => finishDrag(e));
canvas.addEventListener('pointercancel', e => finishDrag(e, true));
canvas.addEventListener('lostpointercapture', e => finishDrag(e, true));
$('btnFull').addEventListener('click', () => { if (imageReady && !busy) chooseRegion({ x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }); });
$('btnClearRegion').addEventListener('click', () => { if (!busy) chooseRegion(null); });
$('regionList').addEventListener('click', event => {
  const index = event.target.closest('[data-remove-region]')?.dataset.removeRegion;
  if (index != null && !busy) setRegions(regions.filter((_, i) => i !== Number(index)));
});
new ResizeObserver(syncOverlay).observe(stage);
window.addEventListener('resize',syncOverlay);
function releaseImageUrl() { if(imageUrl){URL.revokeObjectURL(imageUrl);imageUrl=null;} }
function processImage(file, source = 'upload') {
  if (!file || busy || cameraPending) return;
  if (!file.type.startsWith('image/')) return setStatus('warning', 'Vui lòng chọn một tệp ảnh.');
  if (file.size > 10 * 1024 * 1024) return setStatus('warning', 'Ảnh quá lớn (tối đa 10 MB).');
  const run = ++inferenceRun;

  stopCamera(); imageReady=false; regions=[]; draftRegion=null; dragStart=null; dragPointer=null; resetStage(); paintRegion(); renderRegionList(); releaseImageUrl();
  mode = source; lastName = source === 'camera' ? `camera-${Date.now()}.jpg` : file.name;
  $('placeholder').classList.add('d-none'); stage.classList.add('has-media'); img.classList.remove('d-none');
  $('stageCaption').innerHTML = '<i class="live-indicator"></i> Đang mở ảnh';
  updateButtons();
  img.onload = () => {
    if(run!==inferenceRun)return;
    imageReady=true;
    clearResultsForRegion(); syncOverlay();
    $('stageCaption').innerHTML = '<i class="live-indicator"></i> Ảnh sẵn sàng';
    $('captureHint').textContent = 'Kéo nhiều lần để chọn các vùng cần xem, hoặc chọn Toàn ảnh.';
    setStatus('success','Ảnh đã sẵn sàng. Khoanh vùng rồi bấm Phân tích ảnh.');
    updateButtons();
  };
  img.onerror=()=>{ if(run!==inferenceRun)return; imageReady=false; img.classList.add('d-none'); stage.classList.remove('has-media'); $('placeholder').classList.remove('d-none'); releaseImageUrl(); setStatus('danger','Không đọc được ảnh. Hãy chọn JPG, PNG hoặc WEBP khác.'); updateButtons(); };
  imageUrl=URL.createObjectURL(file); img.src=imageUrl;
}
$('fileInput').addEventListener('change', e => {processImage(e.target.files[0]); e.target.value='';});
for (const dropZone of [$('uploadZone'), stage]) {
  dropZone.addEventListener('dragover', event => {
    event.preventDefault();
    if (!busy && !cameraPending) dropZone.classList.add('dragging');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
  dropZone.addEventListener('drop', event => {
    event.preventDefault();
    dropZone.classList.remove('dragging');
    processImage(event.dataTransfer.files[0]);
  });
}
for (const control of [...recognitionOptions.map($), ...scanOptions]) {
  control.addEventListener('change', () => {
    updateSettingsSummary();
    if (!imageReady || busy) return;
    clearResultsForRegion();
    setStatus('info', 'Đã đổi tùy chọn. Bấm Phân tích ảnh để chạy lại vùng đã chọn.');
  });
}

function regionPlan(region, index, scanMode) {
  const edge = scanMode === 'maximum' ? MAX_INPUT_EDGE : 960;
  const scale = Math.min(1, edge / Math.max(region.w, region.h));
  return { region, index, width: Math.max(1, Math.round(region.w * scale)), height: Math.max(1, Math.round(region.h * scale)) };
}

function makeRegionInput(plan) {
  const { region, width, height } = plan;
  const input = document.createElement('canvas');
  input.width = width; input.height = height;
  input.getContext('2d').drawImage(img, region.x, region.y, region.w, region.h, 0, 0, width, height);
  return input;
}

function originalDetection(item, plan) {
  const { region, width, height, index } = plan;
  const [x, y, w, h] = item.bbox;
  const edges = new Set(item.clippedEdges || []);
  if (region.x > 0 && x <= width * .035) edges.add('left');
  if (region.y > 0 && y <= height * .035) edges.add('top');
  if (region.x + region.w < img.naturalWidth && x + w >= width * .965) edges.add('right');
  if (region.y + region.h < img.naturalHeight && y + h >= height * .965) edges.add('bottom');
  return { ...item, regionIndex: index, clippedEdges: [...edges],
    bbox: [region.x + x * region.w / width, region.y + y * region.h / height,
      w * region.w / width, h * region.h / height] };
}

function localDetections(items, plan) {
  const { region, width, height } = plan;
  return items.flatMap(item => {
    const [x, y, w, h] = item.bbox;
    const local = clipDetection({ ...item,
      bbox: [(x - region.x) * width / region.w, (y - region.y) * height / region.h,
        w * width / region.w, h * height / region.h] }, width, height);
    return local ? [local] : [];
  });
}

async function verifyUncertainDetections(detections, plans) {
  // A few small, uncertain objects can benefit from a closer look at the original pixels.
  const candidates = detections.filter(item => {
    const region = plans[item.regionIndex].region;
    const relativeArea = boxArea(item.bbox) / (region.w * region.h);
    const key = recognitionKey(item.class);
    const relatedLabels = ANIMAL_CLASSES.has(key) || VEHICLE_CLASSES.has(key) || FRUIT_CLASSES.has(key) ||
      ['bottle', 'vase', 'wine glass', 'cup'].includes(key);
    return item.source === 'coco' && item.score >= .55 && item.score < .83 &&
      relativeArea >= .002 && relativeArea <= .18 && relatedLabels;
  }).sort((a, b) => b.score - a.score).slice(0, 3);
  if (!candidates.length) return detections;

  const crop = document.createElement('canvas');
  const corrections = new Map();
  try {
    for (const item of candidates) {
      const region = plans[item.regionIndex].region;
      const [x, y, w, h] = item.bbox;
      const left = Math.max(region.x, x - w * .16), top = Math.max(region.y, y - h * .16);
      const width = Math.min(region.x + region.w, x + w * 1.16) - left;
      const height = Math.min(region.y + region.h, y + h * 1.16) - top;
      const scale = Math.min(3, 512 / Math.max(width, height));
      crop.width = Math.max(1, Math.round(width * scale));
      crop.height = Math.max(1, Math.round(height * scale));
      crop.getContext('2d').drawImage(img, left, top, width, height, 0, 0, crop.width, crop.height);
      const scaleX = width / crop.width, scaleY = height / crop.height;
      try {
        const key = recognitionKey(item.class);
        const matches = (await model.detect(crop, 15, .35)).flatMap(raw => {
          const local = clipDetection(raw, crop.width, crop.height);
          if (!local) return [];
          const candidateKey = recognitionKey(local.class);
          if (candidateKey !== key && !competingDetectionLabels(key, candidateKey)) return [];
          const [cx, cy, cw, ch] = local.bbox;
          const bbox = [left + cx * scaleX, top + cy * scaleY, cw * scaleX, ch * scaleY];
          return boxIoU(bbox, item.bbox) >= .50 ? [{ ...local, bbox }] : [];
        }).sort((a, b) => b.score - a.score);
        const best = matches[0];
        // Change the class only when the second view clearly identifies the same object.
        if (best && recognitionKey(best.class) !== key && best.score >= .86 && best.score - item.score >= .10) {
          corrections.set(item, { ...item, class: best.class, score: best.score, displayLabel: best.displayLabel });
        }
      } catch {
        // The initial detection remains usable if the additional inference fails.
      }
    }
  } finally {
    crop.width = crop.height = 0;
  }
  return corrections.size ? mergeDetections(detections.map(item => corrections.get(item) || item)) : detections;
}

async function analyzeRegion() {
  if (!imageReady || !regions.length || busy || running || dragStart) return;
  const scanMode = getScanMode();
  const plans = regions.map((region, index) => regionPlan({ ...region }, index, scanMode));
  busy = true;
  clearResultsForRegion(); updateButtons(); setWorkflow(3);
  $('resultState').textContent = 'Đang phân tích';
  $('resultState').className = 'result-state is-loading';
  setStatus('info', 'Đang phân tích');
  const warnings = new Set();
  const extended = $('extendedModel').checked, scene = $('sceneModel').checked;
  let inferenceMs = 0;
  try {
    await loadModel();
    const core = [];
    // Complete COCO detection across every selected region before the optional detector.
    for (const plan of plans) {
      const input = makeRegionInput(plan);
      try {
        const started = performance.now();
        const detections = await detectImageWithTiles(input, scanMode);
        inferenceMs += performance.now() - started;
        core.push(...detections.map(item => originalDetection(item, plan)));
      } finally { input.width = input.height = 0; }
    }

    const verificationStarted = performance.now();
    const coco = await verifyUncertainDetections(mergeDetections(core), plans);
    inferenceMs += performance.now() - verificationStarted;
    const protectedCoco = coco.filter(item => item.score >= AUTO_THRESHOLD);
    const additions = [];
    const scenes = new Map();
    let owlAvailable;
    if (scene) {
      try { await loadClassifier(); } catch { warnings.add('MobileNet chưa tải được'); }
    }

    for (const plan of plans) {
      const input = makeRegionInput(plan);
      let search = null;
      try {
        const localCore = localDetections(coco, plan);
        const recognized = localDetections([...protectedCoco, ...additions.filter(item => item.score >= AUTO_THRESHOLD)], plan);
        const autoFan = !extended && !localCore.some(item => item.score >= AUTO_THRESHOLD);
        if (extended || autoFan) {
          search = maskedOpenWorldImage(input, recognized);
          if (search) {
            if (owlAvailable === undefined) {
              try { await loadExtended(); owlAvailable = true; }
              catch { owlAvailable = false; warnings.add('OWL-ViT chưa tải được'); }
            }
            if (owlAvailable) {
              const started = performance.now();
              try {
                const found = await detectOpenWorld(search, autoFan ? FAN_OPEN_WORLD_LABELS : OPEN_WORLD_LABELS);
                const localNew = mergeDetections(found.filter(item => isNewOpenWorldObject(item, recognized)));
                additions.push(...localNew.map(item => originalDetection(item, plan)));
              } catch {
                warnings.add('OWL-ViT không hoàn thành nhận diện bổ sung');
              } finally { inferenceMs += performance.now() - started; }
            }
          }
        }
        if (scene) {
          const started = performance.now();
          const labels = await classifyImageWithTiles(input);
          for (const label of labels) {
            if (!scenes.has(label.label) || scenes.get(label.label).probability < label.probability) scenes.set(label.label, label);
          }
          if (plans.length === 1) lastBackground = inspectSceneBackground(input, localCore);
          inferenceMs += performance.now() - started;
        }
      } finally {
        if (search && search !== input) search.width = search.height = 0;
        input.width = input.height = 0;
      }
    }

    // Global filtering handles overlap between different selected regions and model outputs.
    const uniqueNew = mergeDetections(additions).filter(item => isNewOpenWorldObject(item, protectedCoco));
    const remainingCoco = coco.filter(item => item.score < AUTO_THRESHOLD);
    const combined = [...protectedCoco, ...mergeDetections([...remainingCoco, ...uniqueNew])]
      .filter(item => item.score >= AUTO_THRESHOLD).sort((a, b) => b.score - a.score);
    if (combined.length > 100) warnings.add('Đang hiển thị tối đa 100 vật thể có độ tin cậy cao nhất');
    const predictions = combined.slice(0, 100);
    lastSceneLabels = [...scenes.values()].sort((a, b) => b.probability - a.probability);
    lastAnalyzedRegions = plans.length;
    lastW = img.naturalWidth; lastH = img.naturalHeight;
    const colorSample = document.createElement('canvas'), colorStarted = performance.now();
    lastFiltered = predictions.map((item, objectId) => ({ ...item, objectId, gender: null,
      color: estimateObjectColor(img, item, colorSample, plans[item.regionIndex].region)
    }));
    colorSample.width = colorSample.height = 0;
    lastMs = Math.round(inferenceMs + performance.now() - colorStarted);
    $('ms').textContent = lastMs;
    updateGroupFilter(lastFiltered);
    refresh(); syncOverlay();
    $('resultState').textContent = lastFiltered.length + ' vật thể';
    $('resultState').className = 'result-state is-ready';
    setWorkflow(4);
    setStatus(warnings.size ? 'warning' : 'success', 'Hoàn thành phân tích', [...warnings].join(' · '));
  } catch (error) {
    $('resultState').textContent = 'Phân tích thất bại';
    $('resultState').className = 'result-state';
    setWorkflow(2);
    setStatus('danger', 'Không thể phân tích: ' + error.message + '. Hãy kiểm tra Internet và thử lại.');
  } finally {
    busy = false;
    updateButtons();
  }
}
$('btnAnalyze').addEventListener('click', analyzeRegion);

// ---------- Camera ----------
async function startCamera() {
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  video.srcObject = stream;
  if(!video.videoWidth) await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Camera không trả về hình ảnh')),10000); video.onloadedmetadata=()=>{clearTimeout(timer);resolve();};});
  inferenceRun++; imageReady=false; regions=[]; draftRegion=null; dragStart=null; dragPointer=null; releaseImageUrl(); paintRegion(); renderRegionList();
  resetStage(); canvas.style.cssText='';
  mode = 'camera';
  lastName = 'camera';
  $('metricSource').textContent = 'Camera trực tiếp';
  stage.classList.add('has-media');
  img.classList.add('d-none');
  $('placeholder').classList.add('d-none');
  video.classList.remove('d-none');
  running = true;
  $('btnCamera').innerHTML = '<span>◉</span> Tắt camera';
  $('btnCamera').classList.add('is-running');
  $('btnCapture').classList.remove('d-none');
  $('btnCapture').disabled = false;
  $('stageCaption').innerHTML = '<i class="live-indicator"></i> Camera đang hoạt động';
  $('captureHint').textContent = 'Căn chỉnh đối tượng, chụp ảnh rồi khoanh vùng.';
  setWorkflow(1);
  setStatus('success', 'Camera sẵn sàng. Căn chỉnh hình ảnh rồi bấm “Chụp ảnh”.');
}

function stopCamera() {
  const wasRunning=running;
  running = false;
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  video.classList.add('d-none');
  $('btnCapture').classList.add('d-none');
  $('btnCapture').disabled = true;
  if (wasRunning) {
    stage.classList.remove('has-media');
    $('placeholder').classList.remove('d-none');
    $('stageCaption').innerHTML = '<i class="live-indicator"></i> Khung xem trước';
    $('captureHint').textContent = 'Chụp ảnh bằng camera để bắt đầu phân tích.';
  }
  $('btnCamera').innerHTML = '<span>◉</span> Dùng camera';
  $('btnCamera').classList.remove('is-running');
}

function captureCameraFrame() {
  if (!running || !video.videoWidth || !video.videoHeight) {
    setStatus('warning', 'Camera chưa sẵn sàng để chụp. Hãy đợi hình ảnh xuất hiện rồi thử lại.');
    return;
  }
  cameraPending=true; updateButtons();
  setStatus('info', 'Đang chụp ảnh từ camera…');
  const capture = document.createElement('canvas');
  const scale = Math.min(1, 1920 / video.videoWidth);
  capture.width = Math.round(video.videoWidth * scale);
  capture.height = Math.round(video.videoHeight * scale);
  capture.getContext('2d').drawImage(video, 0, 0, capture.width, capture.height);
  capture.toBlob(blob => {
    capture.width = capture.height = 0;
    cameraPending=false; updateButtons();
    if (!blob) {
      setStatus('danger', 'Không thể chụp ảnh từ camera. Vui lòng thử lại.');
      $('btnCapture').disabled = !running;
      return;
    }
    const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
    processImage(file, 'camera');
  }, 'image/jpeg', .9);
}

$('btnCamera').addEventListener('click', async () => {
  if (busy || cameraPending) return;
  if (running) { stopCamera(); updateButtons(); return; }
  cameraPending=true;updateButtons();
  try { await startCamera(); }
  catch (e) { stopCamera(); setStatus('danger', 'Không truy cập được camera: ' + e.message); }
  finally {cameraPending=false;updateButtons();}
});
$('btnCapture').addEventListener('click', captureCameraFrame);

// ---------- Lưu lịch sử (gửi JSON kết quả lên server, không gửi ảnh) ----------
$('btnSave').addEventListener('click', async () => {
  if (!me || !lastW || busy || saving) return;
  saving = true;
  updateButtons();
  try {
    const r = await api('/api/history', {
      method: 'POST',
      body: {
        source: mode, image_name: lastName, threshold: AUTO_THRESHOLD,
        inference_ms: lastMs, results: lastFiltered
      }
    });
    setStatus('success', 'Đã lưu vào lịch sử (bản ghi #' + r.id + ').');
  } catch (e) { setStatus('danger', e.message); }
  finally { saving = false; updateButtons(); }
});

// ---------- Tải ảnh đã vẽ khung ----------
$('btnDownload').addEventListener('click', () => {
  if (!lastW || busy) return;
  const tmp = document.createElement('canvas');
  tmp.width = lastW; tmp.height = lastH;
  const c = tmp.getContext('2d');
  c.drawImage(img, 0, 0, lastW, lastH);
  c.drawImage(canvas, 0, 0, lastW, lastH);
  tmp.toBlob(blob => {
    tmp.width = tmp.height = 0;
    if (!blob) return setStatus('danger', 'Không thể tạo ảnh PNG. Hãy thử ảnh nhỏ hơn.');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ket-qua-nhan-dien.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, 'image/png');
});

const resultTabs = Array.from(document.querySelectorAll('[data-result-tab]'));
const resultPanes = document.querySelectorAll('[data-result-pane]');

function selectResultTab(button) {
  resultTabs.forEach(tab => {
    const selected = tab === button;
    tab.classList.toggle('active', selected);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  resultPanes.forEach(pane =>
    pane.classList.toggle('active', pane.dataset.resultPane === button.dataset.resultTab));
}

resultTabs.forEach((button, index) => {
  button.addEventListener('click', () => selectResultTab(button));
  button.addEventListener('keydown', event => {
    const last = resultTabs.length - 1;
    const next = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectResultTab(resultTabs[next]);
    resultTabs[next].focus();
  });
});

window.addEventListener('pagehide', event => {
  stopCamera();
  if (!event.persisted) releaseImageUrl();
});
window.addEventListener('pageshow', event => { if (event.persisted) updateButtons(); });

updateButtons();
initNav('home').then(user=>{me=user;updateButtons();}).catch(()=>{setStatus('warning','Không kết nối được máy chủ tài khoản. Bạn vẫn có thể nhận diện ảnh.');});
