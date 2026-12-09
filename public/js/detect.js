// Nhận diện đối tượng trên trình duyệt bằng TensorFlow.js + COCO-SSD
const $ = id => document.getElementById(id);
const img = $('preview'), video = $('video'), canvas = $('overlay');
const stage = document.querySelector('.stage');
const ctx = canvas.getContext('2d');

let model = null, imageClassifier = null, zeroShotClassifier = null, openWorldDetector = null, stream = null, running = false;
let mode = null;                       // 'upload' | 'camera'
let me = null;                         // người dùng đang đăng nhập (hoặc null)
let lastPreds = [], lastFiltered = [], lastSceneLabels = [], lastMs = 0, lastName = '', lastW = 0, lastH = 0;
let inferenceRun = 0;
let roi = null, dragStart = null, dragPointer = null, busy = false, cameraPending = false, imageReady = false, imageUrl = null;
let corePromise = null, classifierPromise = null, extendedPromise = null;
const scriptPromises = new Map();
const MAX_INPUT_EDGE = 1280;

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
    const rawLabel = String(prediction.className || '').toLowerCase().replace(/[_-]/g, ' ');
    const match = SCENE_LABEL_HINTS.find(([term]) => rawLabel.includes(term));
    const zeroShotMatch = ZEROSHOT_LABELS.find(([english]) =>
      rawLabel === english || rawLabel.includes(english));
    const cocoLabel = classNameVi(prediction.className);
    const label = match ? match[1] : zeroShotMatch ? zeroShotMatch[1] : cocoLabel === 'đối tượng khác'
      ? 'Nhãn khác (chưa có bản dịch)'
      : cocoLabel;
    if (!bestByLabel.has(label) || bestByLabel.get(label).probability < prediction.probability) {
      bestByLabel.set(label, { label, probability: prediction.probability });
    }
  });
  return [...bestByLabel.values()].sort((a, b) => b.probability - a.probability).slice(0, 5);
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

function getImageTiles(image) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const mode = $('scanMode') ? $('scanMode').value : 'maximum';
  if (mode === 'fast') return [];
  const tileRatio = mode === 'maximum' ? .58 : .68;
  const tileWidth = Math.max(1, Math.round(width * tileRatio));
  const tileHeight = Math.max(1, Math.round(height * tileRatio));
  const grid = mode === 'maximum' ? [0, .5, 1] : [0, 1];
  const lefts = [...new Set(grid.map(position => Math.round((width - tileWidth) * position)))];
  const tops = [...new Set(grid.map(position => Math.round((height - tileHeight) * position)))];
  const tiles = [];
  lefts.forEach(left => tops.forEach(top => {
    const sourceWidth = Math.min(tileWidth, width);
    const sourceHeight = Math.min(tileHeight, height);
    const naturalMax = Math.max(sourceWidth, sourceHeight);
    const scale = naturalMax > 0
      ? Math.min(1.5, Math.max(1, 768 / naturalMax))
      : 1;
    const tile = document.createElement('canvas');
    tile.width = Math.max(1, Math.round(sourceWidth * scale));
    tile.height = Math.max(1, Math.round(sourceHeight * scale));
    tile.getContext('2d').drawImage(image, left, top, sourceWidth, sourceHeight, 0, 0, tile.width, tile.height);
    tiles.push({ canvas: tile, left, top, scale });
  }));
  return tiles;
}

function boxIoU(a, b) {
  const left = Math.max(a[0], b[0]);
  const top = Math.max(a[1], b[1]);
  const right = Math.min(a[0] + a[2], b[0] + b[2]);
  const bottom = Math.min(a[1] + a[3], b[1] + b[3]);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  const union = a[2] * a[3] + b[2] * b[3] - intersection;
  return union > 0 ? intersection / union : 0;
}

function mergeDetections(predictions) {
  const merged = [];
  predictions.sort((a, b) => b.score - a.score).forEach(prediction => {
    const duplicate = merged.find(item => {
      if (item.class !== prediction.class) return false;
      const iou = boxIoU(item.bbox, prediction.bbox);
      const [ix, iy, iw, ih] = item.bbox;
      const [px, py, pw, ph] = prediction.bbox;
      const centerX = px + pw / 2;
      const centerY = py + ph / 2;
      const centerInside = centerX >= ix && centerX <= ix + iw && centerY >= iy && centerY <= iy + ih;
      return iou > .28 || centerInside;
    });
    if (!duplicate) {
      merged.push(prediction);
    } else if (prediction.score > duplicate.score) {
      duplicate.score = prediction.score;
      duplicate.bbox = prediction.bbox;
    }
  });
  return merged.slice(0, 100);
}

async function detectImageWithTiles(image) {
  const detections = await model.detect(image, 100, .05);
  const openWorld = $('extendedModel').checked ? await detectOpenWorld(image) : [];
  detections.push(...openWorld);

  const conflicts = {
    'quạt điện': ['airplane','bird','kite','chair','dining table','bench'],
    'quạt để bàn': ['airplane','bird','kite','chair','dining table','bench'],
    'chổi': ['broom','chair','dining table','bench','bottle'],
    'bàn làm việc': ['airplane','bird','kite','bench','dining table','chair'],
    'bàn': ['airplane','bird','kite','bench','dining table','chair'],
    'ghế': ['airplane','bird','kite','bench','dining table'],
    'máy tính xách tay': ['tv','mouse','keyboard','book','backpack'],
    'cây trong chậu': ['potted plant','vase','bottle','cup'],
    'cây': ['potted plant','vase','bottle','cup']
  };
  const filteredCoco = detections.filter(prediction => {
    if (!String(prediction.class).startsWith('openworld:')) return true;
    return true;
  });
  openWorld.forEach(custom => {
    const customLabel = custom.displayLabel;
    const suppressed = conflicts[customLabel] || [];
    for (let i = filteredCoco.length - 1; i >= 0; i--) {
      const existing = filteredCoco[i];
      if (String(existing.class).startsWith('openworld:')) continue;
      if (!suppressed.includes(existing.class)) continue;
      if (boxIoU(existing.bbox, custom.bbox) > .08) filteredCoco.splice(i, 1);
    }
  });
  let activeDetections = filteredCoco;
  if (!$('detailScan').checked) return mergeDetections(activeDetections);
  if ($('scanMode') && $('scanMode').value === 'fast') return mergeDetections(activeDetections);
  const tiles = getImageTiles(image);
  for (let index = 0; index < tiles.length; index++) {
    setStatus('info', `Quét chi tiết vùng ${index + 1}/${tiles.length}…`);
    const tile = tiles[index];
    const tilePredictions = await model.detect(tile.canvas, 100, .05);
    tilePredictions.forEach(prediction => {
      activeDetections.push({
        ...prediction,
        bbox: [
          prediction.bbox[0] / tile.scale + tile.left,
          prediction.bbox[1] / tile.scale + tile.top,
          prediction.bbox[2] / tile.scale,
          prediction.bbox[3] / tile.scale
        ]
      });
    });
  }
  return mergeDetections(activeDetections);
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
  resized.getContext('2d').drawImage(image, 0, 0, resized.width, resized.height);
  let result;
  try {
    result = await openWorldDetector(resized.toDataURL('image/jpeg', .90), {
      candidate_labels: candidateLabels,
      threshold: .08,
      topk: 20
    });
  } catch (error) {
    throw new Error('Bộ phát hiện mở rộng gặp lỗi: ' + error.message);
  }
  const resultRows = Array.isArray(result)
    ? result
    : (result && Array.isArray(result.results) ? result.results : []);
  return resultRows.flatMap(item => {
    const rawLabel = String(item.label || '').toLowerCase();
    const match = labels.find(([english]) => english === rawLabel || rawLabel.includes(english));
    if (!match || Number(item.score || 0) < .12) return [];
    const box = item.box || {};
    const xmin = Number(box.xmin ?? box[0] ?? 0);
    const ymin = Number(box.ymin ?? box[1] ?? 0);
    const xmax = Number(box.xmax ?? box[2] ?? resized.width);
    const ymax = Number(box.ymax ?? box[3] ?? resized.height);
    if (xmax <= xmin || ymax <= ymin) return [];
    return [{
      class: 'openworld:' + match[0],
      score: Math.max(.12, Number(item.score || 0)),
      bbox: [xmin * width / resized.width, ymin * height / resized.height, (xmax - xmin) * width / resized.width, (ymax - ymin) * height / resized.height],
      displayLabel: match[1]
    }];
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
  const classes = new Set(list.map(item => item.class));
  const sceneLabels = lastSceneLabels.map(item => item.label.toLowerCase());
  const sceneText = sceneLabels.join(' ');

  const has = (...names) => names.some(name => classes.has(name));
  const sceneContains = (...terms) => terms.some(term => sceneText.includes(term));

  if (sceneContains('bãi biển', 'seashore', 'bờ biển') || has('surfboard')) {
    return { label: 'Bãi biển / ven biển', detail: 'Hình có thể chụp gần biển, dựa trên đặc trưng cảnh và vật thể phát hiện.', kind: 'is-high' };
  }
  if (sceneContains('rừng', 'công viên', 'khu vườn', 'đường mòn') ||
      (has('person') && (has('potted plant') || classes.has('bench')))) {
    return { label: 'Công viên / khu cây xanh', detail: 'Con người xuất hiện cùng ghế, cây hoặc không gian xanh — có khả năng đang đi dạo ngoài trời.', kind: 'is-medium' };
  }
  if (sceneContains('đường phố', 'đường', 'thành phố', 'xa lộ') ||
      (has('person') && (has('car') || has('bus') || has('bicycle') || has('traffic light') || has('truck'))) ||
      has('traffic light') || has('bus')) {
    return { label: 'Đường phố / khu vực công cộng ngoài trời', detail: 'Có thể đang đi trên vỉa hè hoặc khu vực đông người dựa trên người, xe và biển báo.', kind: 'is-medium' };
  }
  if (sceneContains('phòng khách', 'phòng ngủ', 'nhà bếp', 'văn phòng', 'phòng tắm', 'trong nhà') ||
      (has('chair') || has('couch') || has('dining table') || has('bed') || has('tv') || has('refrigerator'))) {
    return { label: 'Không gian trong nhà', detail: 'Hình có khả năng chụp trong phòng khách, văn phòng hoặc nhà ở.', kind: 'is-medium' };
  }
  if (has('person') && has('backpack')) {
    return { label: 'Ngoài trời / khu vực công cộng', detail: 'Có người và ba lô; có thể là khu phố, công viên hoặc khu du lịch.', kind: 'is-low' };
  }
  if (has('person')) {
    return { label: 'Khu vực có con người', detail: 'Mô hình phát hiện người nhưng chưa đủ đặc trưng để xác định chắc chắn là công viên hay đường phố.', kind: 'is-low' };
  }
  if (sceneLabels.length) {
    return { label: sceneLabels.slice(0, 2).join(' / '), detail: 'Gợi ý dựa trên kết quả phân loại toàn cảnh của MobileNet.', kind: 'is-low' };
  }
  return { label: 'Chưa xác định', detail: 'Bấm phân tích lại, bật gợi ý bối cảnh và chọn vùng ảnh rõ hơn để cải thiện kết quả.', kind: 'is-low' };
}

function setStatus(type, text) {
  $('status').className = 'status-banner alert alert-' + type;
  $('status').textContent = text;
}
const getThreshold = () => $('threshold').value / 100;

function setWorkflow(step) {
  document.querySelectorAll('.workflow-step').forEach((item, index) => {
    item.classList.toggle('active', index + 1 === step);
    item.classList.toggle('complete', index + 1 < step);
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
  $('btnClearRegion').disabled = !selectable || !roi;
  $('btnAnalyze').disabled = !selectable || !roi || !!dragStart;
  $('btnAnalyze').textContent = busy ? 'Đang phân tích…' : '✦ Phân tích ảnh';
  for (const id of ['scanMode','detailScan','extendedModel','sceneModel','threshold']) $(id).disabled = busy;
  const hasResult = imageReady && lastW > 0 && !busy;
  $('btnSave').disabled = !(me && hasResult);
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
      setStatus('info', 'Đang tải mô hình COCO-SSD. Lần đầu cần kết nối Internet…');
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
    setStatus('info', 'Đang tải OWL-ViT (chỉ khi bật nhận diện mở rộng)…');
    const transformers = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6');
    openWorldDetector = await transformers.pipeline('zero-shot-object-detection','Xenova/owlvit-base-patch32',{dtype:'q8'});
  })().catch(e => { extendedPromise = null; throw e; });
  return extendedPromise;
}
async function loadClassifier() {
  if (!classifierPromise) classifierPromise = (async () => {
    setStatus('info','Đang tải MobileNet để gợi ý nội dung vùng ảnh…');
    await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1');
    imageClassifier = await mobilenet.load({version:2, alpha:1.0});
  })().catch(e => { classifierPromise = null; throw e; });
  return classifierPromise;
}

// ---------- Vẽ kết quả lên canvas ----------
function drawResults(preds, w, h) {
  canvas.width = w; canvas.height = h;
  ctx.clearRect(0, 0, w, h);
  const fontSize = Math.max(14, Math.round(w / 45));
  ctx.lineWidth = Math.max(2, w / 300);
  ctx.font = fontSize + 'px Arial';

  const filtered = preds.filter(p => p.score >= getThreshold());
  filtered.forEach(p => {
    const [x, y, bw, bh] = p.bbox;
    ctx.strokeStyle = '#21a89a';
    ctx.strokeRect(x, y, bw, bh);
    const label = predictionLabel(p) + ' ' + Math.round(p.score * 100) + '%';
    const tw = ctx.measureText(label).width + 8;
    const ty = Math.max(0, y - fontSize - 6);
    ctx.fillStyle = '#146b64';
    ctx.fillRect(x, ty, tw, fontSize + 6);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x + 4, ty + fontSize);
  });
  return filtered;
}

function showTable(list) {
  $('resultBody').innerHTML = list.length ? list.map(p =>
    `<tr><td><span class="object-tag">${esc(predictionLabel(p))}</span></td><td><span class="confidence-pill">
      <span class="confidence-track"><span style="width:${Math.round(p.score * 100)}%"></span></span>
      ${(p.score * 100).toFixed(1)}%</span></td></tr>`).join('')
    : '<tr class="empty-row"><td colspan="2"><span class="empty-state-icon">⌕</span><br>Không phát hiện đối tượng phù hợp<br><small>Thử giảm ngưỡng tin cậy hoặc chọn ảnh khác</small></td></tr>';
  const count = {};
  list.forEach(p => { count[p.class] = (count[p.class] || 0) + 1; });
  const text = Object.entries(count).map(([k, v]) => `${predictionLabel(k)}: ${v}`).join(' | ');
  const sceneText = lastSceneLabels.length
    ? ` Gợi ý vùng ảnh (không phải số lượng vật thể): ${lastSceneLabels.slice(0, 3).map(item => item.label).join(', ')}.`
    : '';
  const sceneContext = inferSceneContext(list);
  const contextText = ` Bối cảnh gợi ý: ${sceneContext.label}.`;
  $('resultCount').textContent = list.length;
  $('metricObjects').textContent = list.length || '0';
  $('summary').textContent = list.length
    ? `Tổng cộng ${list.length} đối tượng · ${text}.${contextText}${sceneText}`
    : sceneText
      ? `Chưa nhận diện được vật thể phù hợp ở ngưỡng này.${contextText}${sceneText}`
      : `Chưa tìm thấy đối tượng ở ngưỡng tin cậy hiện tại.${contextText}`;
  updateInsights(list);
}

function renderSceneClassification(list = []) {
  const context = inferSceneContext(list);
  const contextCard = `
    <div class="scene-context-card">
      <div class="scene-context-heading"><strong>Bối cảnh gợi ý</strong><span class="scene-confidence ${context.kind}">Ước tính</span></div>
      <h4>${esc(context.label)}</h4>
      <p>${esc(context.detail)}</p>
    </div>`;
  if (!lastSceneLabels.length) {
    const message = !$('sceneModel').checked
      ? 'Bật Gợi ý nội dung vùng ảnh trong Tùy chỉnh rồi phân tích lại để dùng MobileNet.'
      : imageClassifier ? 'Chưa có gợi ý phân loại vùng ảnh.' : 'Bộ phân loại chưa sẵn sàng; nhận diện vật thể vẫn hoạt động.';
    return `<section class="scene-classification">
      <div class="scene-classification-heading"><h4>Gợi ý nội dung ảnh</h4><span class="scene-model-tag">MobileNet</span></div>
      <p class="scene-classification-note">Phân loại toàn cảnh để tham khảo, không phải danh sách đếm vật thể.</p>
      ${contextCard}
      <div class="scene-classification-empty">${message}</div>
    </section>`;
  }
  const bestScore = lastSceneLabels[0].probability;
  const confidence = bestScore >= .5 ? 'Tương đối cao' : bestScore >= .2 ? 'Trung bình' : 'Thấp';
  const confidenceClass = bestScore >= .5 ? 'is-high' : bestScore >= .2 ? 'is-medium' : 'is-low';
  return `<section class="scene-classification">
    <div class="scene-classification-heading"><h4>Gợi ý nội dung ảnh</h4><span class="scene-model-tag">MobileNet</span></div>
    <div class="scene-classification-meta"><p>Phân loại toàn cảnh để tham khảo, không phải danh sách đếm vật thể.</p>
      <span class="scene-confidence ${confidenceClass}">Độ tin cậy ${confidence}</span></div>
    ${contextCard}
    <div class="scene-predictions">${lastSceneLabels.slice(0, 3).map((item, index) =>
      `<div class="scene-prediction"><span class="scene-rank">${String(index + 1).padStart(2, '0')}</span>
        <strong>${esc(item.label)}</strong><span class="scene-score">${(item.probability * 100).toFixed(1)}%</span></div>`
    ).join('')}</div>
  </section>`;
}

function updateInsights(list) {
  if (!list.length) {
    $('analysisContent').innerHTML = `${renderSceneClassification(list)}
      <div class="analysis-empty"><span>◌</span><strong>Chưa có đối tượng phù hợp</strong><small>Điều chỉnh ngưỡng tin cậy hoặc chọn một hình ảnh rõ nét hơn.</small></div>`;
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
  lastFiltered = drawResults(lastPreds, lastW, lastH);
  showTable(lastFiltered);
}

function resetStage() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  $('resultBody').innerHTML = '<tr class="empty-row"><td colspan="2"><span class="empty-state-icon">⌕</span><br>Đang chờ kết quả nhận diện<br><small>Khoanh vùng và bấm Phân tích ảnh</small></td></tr>';
  $('summary').textContent = 'Kết quả nhận diện sẽ hiển thị tại đây.';
  $('resultCount').textContent = '0';
  $('metricObjects').textContent = '—';
  $('ms').textContent = '0';
  lastSceneLabels = []; lastMs = 0;
  $('metricSource').textContent = '—';
  $('imageDimensions').textContent = '';
  $('resultState').textContent = 'Chưa phân tích';
  $('resultState').className = 'result-state';
  updateInsights([]);
  lastPreds = []; lastFiltered = []; lastW = 0; lastH = 0;
  setWorkflow(1);
  updateButtons();
}

// ---------- Select an image and draw a region in original-image coordinates ----------
function syncOverlay() {
  if (!imageReady || img.classList.contains('d-none')) return;
  const r = img.getBoundingClientRect(), st = stage.getBoundingClientRect();
  Object.assign(canvas.style, {left: `${r.left-st.left-stage.clientLeft}px`, top: `${r.top-st.top-stage.clientTop}px`, width: `${r.width}px`, height: `${r.height}px`});
  paintRegion();
}
function paintRegion() {
  const box = $('roiBox');
  if (!roi || !imageReady) { box.hidden = true; $('regionLabel').textContent = 'Chưa chọn vùng'; return; }
  const r = img.getBoundingClientRect(), st = stage.getBoundingClientRect();
  const sx = r.width/img.naturalWidth, sy = r.height/img.naturalHeight;
  Object.assign(box.style, {left:`${r.left-st.left-stage.clientLeft+roi.x*sx}px`,top:`${r.top-st.top-stage.clientTop+roi.y*sy}px`,width:`${roi.w*sx}px`,height:`${roi.h*sy}px`});
  box.hidden = false;
  $('regionLabel').textContent = `Vùng: ${Math.round(roi.w)} × ${Math.round(roi.h)} px`;
}
function pointFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  return {x: Math.max(0,Math.min(img.naturalWidth,(e.clientX-r.left)*img.naturalWidth/r.width)),y:Math.max(0,Math.min(img.naturalHeight,(e.clientY-r.top)*img.naturalHeight/r.height))};
}
function clearResultsForRegion() {
  resetStage();
  if (imageReady) {
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    $('imageDimensions').textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
    $('metricSource').textContent = mode === 'camera' ? 'Camera' : 'Tệp ảnh';
    setWorkflow(2);
  }
}
function chooseRegion(region) {
  roi = region; clearResultsForRegion(); paintRegion();
  $('captureHint').textContent = roi ? 'Đã chọn vùng. Bấm Phân tích ảnh để bắt đầu.' : 'Kéo chuột hoặc ngón tay trên ảnh để khoanh vùng, hoặc chọn Toàn ảnh.';
  updateButtons();
}
canvas.addEventListener('pointerdown',e=>{
  if (!imageReady || busy || running || dragStart || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault(); dragPointer=e.pointerId; dragStart=pointFromEvent(e); canvas.setPointerCapture(e.pointerId);
  roi=null; clearResultsForRegion(); paintRegion(); updateButtons();
});
canvas.addEventListener('pointermove',e=>{
  if (!dragStart || e.pointerId!==dragPointer) return;
  const p=pointFromEvent(e); roi={x:Math.min(p.x,dragStart.x),y:Math.min(p.y,dragStart.y),w:Math.abs(p.x-dragStart.x),h:Math.abs(p.y-dragStart.y)}; paintRegion();
});
function finishDrag(e,cancel=false) {
  if (!dragStart || e.pointerId!==dragPointer) return;
  if (!cancel) {const p=pointFromEvent(e); roi={x:Math.min(p.x,dragStart.x),y:Math.min(p.y,dragStart.y),w:Math.abs(p.x-dragStart.x),h:Math.abs(p.y-dragStart.y)};}
  dragStart=null; dragPointer=null;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  if (cancel || !roi || roi.w<8 || roi.h<8) { chooseRegion(null); return; }
  const x=Math.floor(roi.x),y=Math.floor(roi.y);
  chooseRegion({x,y,w:Math.min(img.naturalWidth-x,Math.ceil(roi.x+roi.w)-x),h:Math.min(img.naturalHeight-y,Math.ceil(roi.y+roi.h)-y)});
}
canvas.addEventListener('pointerup',e=>finishDrag(e));
canvas.addEventListener('pointercancel',e=>finishDrag(e,true));
canvas.addEventListener('lostpointercapture',e=>finishDrag(e,true));
$('btnFull').addEventListener('click',()=>{if(imageReady&&!busy)chooseRegion({x:0,y:0,w:img.naturalWidth,h:img.naturalHeight});});
$('btnClearRegion').addEventListener('click',()=>{if(!busy)chooseRegion(null);});
new ResizeObserver(syncOverlay).observe(stage);
window.addEventListener('resize',syncOverlay);
function releaseImageUrl() { if(imageUrl){URL.revokeObjectURL(imageUrl);imageUrl=null;} }
function processImage(file, source = 'upload') {
  if (!file || busy || cameraPending) return;
  if (!file.type.startsWith('image/')) return setStatus('warning', 'Vui lòng chọn một tệp ảnh.');
  if (file.size > 10 * 1024 * 1024) return setStatus('warning', 'Ảnh quá lớn (tối đa 10 MB).');
  const run = ++inferenceRun;
  stopCamera(); imageReady=false; roi=null; dragStart=null; dragPointer=null; resetStage(); paintRegion(); releaseImageUrl();
  mode = source; lastName = source === 'camera' ? `camera-${Date.now()}.jpg` : file.name;
  $('placeholder').classList.add('d-none'); stage.classList.add('has-media'); img.classList.remove('d-none');
  $('stageCaption').innerHTML = '<i class="live-indicator"></i> Đang mở ảnh';
  updateButtons();
  img.onload = () => {
    if(run!==inferenceRun)return;
    imageReady=true; canvas.width=img.naturalWidth; canvas.height=img.naturalHeight;
    clearResultsForRegion(); syncOverlay();
    $('stageCaption').innerHTML = '<i class="live-indicator"></i> Ảnh sẵn sàng';
    $('captureHint').textContent = 'Kéo trên ảnh để khoanh vùng, hoặc chọn Toàn ảnh.';
    setStatus('success','Ảnh đã sẵn sàng. Khoanh vùng rồi bấm Phân tích ảnh.');
    updateButtons();
  };
  img.onerror=()=>{ if(run!==inferenceRun)return; imageReady=false; img.classList.add('d-none'); stage.classList.remove('has-media'); $('placeholder').classList.remove('d-none'); releaseImageUrl(); setStatus('danger','Không đọc được ảnh. Hãy chọn JPG, PNG hoặc WEBP khác.'); updateButtons(); };
  imageUrl=URL.createObjectURL(file); img.src=imageUrl;
}
$('fileInput').addEventListener('change', e => {processImage(e.target.files[0]); e.target.value='';});
$('uploadZone').addEventListener('dragover', e => {e.preventDefault(); if(!busy)$('uploadZone').classList.add('dragging');});
$('uploadZone').addEventListener('dragleave', () => $('uploadZone').classList.remove('dragging'));
$('uploadZone').addEventListener('drop', e => {e.preventDefault(); $('uploadZone').classList.remove('dragging'); processImage(e.dataTransfer.files[0]);});
$('threshold').addEventListener('input', e => { $('thLabel').textContent=e.target.value; if(lastW&&!busy){refresh();$('resultState').textContent=`${lastFiltered.length} vật thể trong vùng`;} });
for (const id of ['scanMode','detailScan','extendedModel','sceneModel']) $(id).addEventListener('change',()=>{if(imageReady&&!busy){clearResultsForRegion();setStatus('info','Đã đổi tùy chọn. Bấm Phân tích ảnh để chạy lại vùng đã chọn.');updateButtons();}});
async function analyzeRegion() {
  if (!imageReady || !roi || busy || running || dragStart) return;
  busy=true; const region={...roi}; clearResultsForRegion(); updateButtons(); setWorkflow(3);
  $('resultState').textContent='Đang phân tích'; $('resultState').className='result-state is-loading';
  const warnings=[];
  try {
    await loadModel();
    if ($('extendedModel').checked) {try{await loadExtended();}catch(e){warnings.push('OWL-ViT chưa tải được');}}
    if ($('sceneModel').checked) {try{await loadClassifier();}catch(e){warnings.push('MobileNet chưa tải được');}}
    // Limit working pixels, retain original preview and map the boxes back to it.
    const input=document.createElement('canvas'); const edge=$('scanMode').value==='fast'?960:MAX_INPUT_EDGE;
    const scale=Math.min(1,edge/Math.max(region.w,region.h));
    input.width=Math.max(1,Math.round(region.w*scale)); input.height=Math.max(1,Math.round(region.h*scale));
    input.getContext('2d').drawImage(img,region.x,region.y,region.w,region.h,0,0,input.width,input.height);
    setStatus('info','Đang nhận diện trong vùng đã chọn…');
    let t0=performance.now();
    let inferenceMs=0;
    let predictions;
    try {predictions=await detectImageWithTiles(input);}
    catch(e){
      if(!$('extendedModel').checked||!openWorldDetector)throw e;
      warnings.push('OWL-ViT xử lý lỗi, dùng COCO-SSD thay thế');
      const requested=$('extendedModel').checked; $('extendedModel').checked=false;
      try{predictions=await detectImageWithTiles(input);}finally{$('extendedModel').checked=requested;}
    }
    if (!$('extendedModel').checked && !predictions.some(prediction => prediction.score >= getThreshold())) {
      inferenceMs += performance.now() - t0;
      setStatus('info','COCO-SSD chưa tìm thấy vật thể rõ ràng. Đang thử nhận diện quạt bằng OWL-ViT…');
      try {
        await loadExtended();
        t0=performance.now();
        const fanPredictions=await detectOpenWorld(input,FAN_OPEN_WORLD_LABELS);
        predictions=fanPredictions.sort((a,b)=>b.score-a.score).filter((prediction,index,rows)=>
          rows.slice(0,index).every(previous=>boxIoU(previous.bbox,prediction.bbox)<=.5));
        inferenceMs += performance.now() - t0;
      } catch(e) {
        warnings.push('Không thể tự động nhận diện quạt: ' + e.message);
      }
      t0=performance.now();
    }
    lastSceneLabels=$('sceneModel').checked ? await classifyImageWithTiles(input) : [];
    lastMs=Math.round(inferenceMs+performance.now()-t0);
    lastW=img.naturalWidth;lastH=img.naturalHeight;
    lastPreds=predictions.map(p=>({...p,bbox:[region.x+p.bbox[0]*region.w/input.width,region.y+p.bbox[1]*region.h/input.height,p.bbox[2]*region.w/input.width,p.bbox[3]*region.h/input.height]}));
    $('ms').textContent=lastMs; refresh(); syncOverlay();
    $('resultState').textContent=`${lastFiltered.length} vật thể trong vùng`; $('resultState').className='result-state is-ready';
    setWorkflow(4); setStatus(warnings.length?'warning':'success',`Hoàn tất: ${lastFiltered.length} vật thể trong vùng. ${warnings.join('. ')}`);
  } catch(e) { $('resultState').textContent='Phân tích thất bại'; $('resultState').className='result-state'; setWorkflow(2); setStatus('danger','Không thể phân tích: '+e.message+'. Hãy kiểm tra Internet và thử lại.'); }
  finally {busy=false; updateButtons();}
}
$('btnAnalyze').addEventListener('click', analyzeRegion);

// ---------- Camera ----------
async function startCamera() {
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  video.srcObject = stream;
  if(!video.videoWidth) await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Camera không trả về hình ảnh')),10000); video.onloadedmetadata=()=>{clearTimeout(timer);resolve();};});
  inferenceRun++; imageReady=false; roi=null; dragStart=null; dragPointer=null; releaseImageUrl(); paintRegion();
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
  if (!me || !lastW || busy) return;
  try {
    const r = await api('/api/history', {
      method: 'POST',
      body: {
        source: mode, image_name: lastName, threshold: getThreshold(),
        inference_ms: lastMs, results: lastFiltered
      }
    });
    setStatus('success', 'Đã lưu vào lịch sử (bản ghi #' + r.id + ').');
  } catch (e) { setStatus('danger', e.message); }
});

// ---------- Tải ảnh đã vẽ khung ----------
$('btnDownload').addEventListener('click', () => {
  if (!lastW || busy) return;
  const tmp = document.createElement('canvas');
  tmp.width = lastW; tmp.height = lastH;
  const c = tmp.getContext('2d');
  c.drawImage(mode === 'camera' && running ? video : img, 0, 0, lastW, lastH);
  c.drawImage(canvas, 0, 0);
  const a = document.createElement('a');
  a.href = tmp.toDataURL('image/png');
  a.download = 'ket-qua-nhan-dien.png';
  a.click();
});

document.querySelectorAll('[data-result-tab]').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-result-tab]').forEach(tab => tab.classList.toggle('active', tab === button));
    document.querySelectorAll('[data-result-pane]').forEach(pane =>
      pane.classList.toggle('active', pane.dataset.resultPane === button.dataset.resultTab));
  });
});

// ---------- Start UI immediately, no model download on account navigation ----------
updateButtons();
initNav('home').then(user=>{me=user;updateButtons();}).catch(()=>{setStatus('warning','Không kết nối được máy chủ tài khoản. Bạn vẫn có thể nhận diện ảnh.');});
