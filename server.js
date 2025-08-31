import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// Get current file path (ES module equivalent of __dirname)
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Import our modified SVGnest module and SVG parser
import SVGnest from './src/svgnest-module.js';
import SvgParser from './src/svgparser-module.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}${path.extname(file.originalname)}`);
  }
});

const upload = multer({ 
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'image/svg+xml' || 
        file.mimetype === 'text/xml' || 
        file.mimetype === 'application/xml' ||
        path.extname(file.originalname).toLowerCase() === '.svg') {
      cb(null, true);
    } else {
      cb(new Error('Only SVG files are allowed'));
    }
  }
});

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// In-memory storage for jobs
const jobs = {};

// Parse SVG file and extract parts and bin
function parseSvgFile(filePath, binId) {
  try {
    const svgString = fs.readFileSync(filePath, 'utf8');
    const svgParser = new SvgParser();
    
    // Parse SVG and clean it
    svgParser.load(svgString);
    const svg = svgParser.cleanInput();
    
    // Extract polygons from SVG
    const allParts = [];
    for (let i = 0; i < svg.childNodes.length; i++) {
      const node = svg.childNodes[i];
      if (node.tagName && ['path', 'polygon', 'rect', 'circle', 'ellipse'].includes(node.tagName.toLowerCase())) {
        const polygon = svgParser.polygonify(node);
        if (polygon && polygon.length > 0) {
          allParts.push({
            id: `part${i}`,
            type: 'polygon',
            points: polygon.map(point => [point.x, point.y]),
            originalNode: node.outerHTML
          });
        }
      }
    }
    
    if (allParts.length === 0) {
      throw new Error('No valid parts found in the SVG');
    }
    
    // If binId is specified, use that part as the bin
    let bin = null;
    let parts = allParts;
    
    if (binId !== undefined && binId !== null) {
      if (binId < 0 || binId >= allParts.length) {
        throw new Error(`Invalid bin ID: ${binId}`);
      }
      bin = allParts[binId];
      parts = allParts.filter((_, index) => index !== binId);
    } else {
      // By default, use the first part as the bin
      bin = allParts[0];
      parts = allParts.slice(1);
    }
    
    return { bin, parts };
  } catch (error) {
    console.error('Error parsing SVG:', error);
    throw error;
  }
}

// API Routes
app.post('/api/jobs/upload', upload.single('svgFile'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No SVG file uploaded' });
    }

    const jobId = uuidv4();
    const binId = req.body.binId ? parseInt(req.body.binId) : 0;
    const filePath = req.file.path;
    
    // Parse the SVG file
    const { bin, parts } = parseSvgFile(filePath, binId);
    
    // Create configuration
    const config = {
      spacing: req.body.spacing ? parseFloat(req.body.spacing) : 0,
      rotations: req.body.rotations ? parseInt(req.body.rotations) : 4,
      populationSize: req.body.populationSize ? parseInt(req.body.populationSize) : 10,
      mutationRate: req.body.mutationRate ? parseInt(req.body.mutationRate) : 10,
      useHoles: req.body.useHoles === 'true',
      exploreConcave: req.body.exploreConcave === 'true'
    };

    // Create a new job
    jobs[jobId] = {
      id: jobId,
      svgFilePath: filePath,
      bin,
      parts,
      config,
      status: 'created',
      progress: 0,
      result: null,
      createdAt: new Date()
    };

    return res.status(201).json({ 
      jobId, 
      status: 'created',
      bin: {
        id: bin.id,
        type: bin.type
      },
      partsCount: parts.length
    });
  } catch (error) {
    console.error('Error creating job:', error);
    return res.status(500).json({ error: 'Failed to create job: ' + error.message });
  }
});

// 新增：同时上传bin和parts的svg文件
app.post('/api/jobs/upload-multiple', upload.fields([
  { name: 'binFile', maxCount: 1 },
  { name: 'partsFile', maxCount: 1 }
]), (req, res) => {
  try {
    if (!req.files || !req.files.binFile || !req.files.partsFile) {
      return res.status(400).json({ error: 'Both bin SVG file and parts SVG file are required' });
    }

    const jobId = uuidv4();
    const binFilePath = req.files.binFile[0].path;
    const partsFilePath = req.files.partsFile[0].path;
    
    // 解析bin文件
    console.log(`Processing bin file: ${binFilePath}`);
    const binSvgString = fs.readFileSync(binFilePath, 'utf8');
    console.log(`Bin SVG content length: ${binSvgString.length}`);
    
    const binParser = new SvgParser();
    binParser.load(binSvgString);
    const binSvg = binParser.cleanInput();
    
    // 提取bin形状
    let bin = null;
    console.log(`Number of child nodes in bin SVG: ${binSvg.childNodes.length}`);
    
    for (let i = 0; i < binSvg.childNodes.length; i++) {
      const node = binSvg.childNodes[i];
      console.log(`Node ${i}: ${node.tagName || 'no tagName'}`);
      
      if (node.tagName && ['path', 'polygon', 'polyline', 'rect', 'circle', 'ellipse'].includes(node.tagName.toLowerCase())) {
        console.log(`Processing node with tag: ${node.tagName.toLowerCase()}`);
        
        // For rect elements, create polygon manually if polygonify fails
        if (node.tagName.toLowerCase() === 'rect') {
          try {
            const x = parseFloat(node.getAttribute('x') || 0);
            const y = parseFloat(node.getAttribute('y') || 0);
            const width = parseFloat(node.getAttribute('width'));
            const height = parseFloat(node.getAttribute('height'));
            
            console.log(`Rect attributes: x=${x}, y=${y}, width=${width}, height=${height}`);
            
            // Create polygon points for rectangle
            const points = [
              { x, y },
              { x: x + width, y },
              { x: x + width, y: y + height },
              { x, y: y + height }
            ];
            
            bin = {
              id: 'bin',
              type: 'polygon',
              points: points.map(point => [point.x, point.y]),
              originalNode: node.outerHTML
            };
            
            console.log(`Manually created polygon for rect with ${points.length} points`);
            break;
          } catch (rectError) {
            console.error('Error creating polygon from rect:', rectError);
          }
        }
        
        // Try regular polygonify for all elements
        try {
          const polygon = binParser.polygonify(node);
          console.log(`Polygon result: ${polygon ? polygon.length + ' points' : 'null'}`);
          
          if (polygon && polygon.length > 0) {
            bin = {
              id: 'bin',
              type: 'polygon',
              points: polygon.map(point => [point.x, point.y]),
              originalNode: node.outerHTML
            };
            console.log(`Created bin with ${polygon.length} points`);
            break;
          }
        } catch (polyError) {
          console.error('Error in polygonify:', polyError);
        }
      }
    }
    
    if (!bin) {
      throw new Error('No valid bin shape found in the bin SVG file');
    }
    
    // 解析parts文件
    const partsSvgString = fs.readFileSync(partsFilePath, 'utf8');
    const partsParser = new SvgParser();
    partsParser.load(partsSvgString);
    const partsSvg = partsParser.cleanInput();
    
    // 提取parts形状
    const parts = [];
    for (let i = 0; i < partsSvg.childNodes.length; i++) {
      const node = partsSvg.childNodes[i];
      if (node.tagName && ['path', 'polygon', 'rect', 'circle', 'ellipse'].includes(node.tagName.toLowerCase())) {
        const polygon = partsParser.polygonify(node);
        if (polygon && polygon.length > 0) {
          parts.push({
            id: `part${i}`,
            type: 'polygon',
            points: polygon.map(point => [point.x, point.y]),
            originalNode: node.outerHTML
          });
        }
      }
    }
    
    if (parts.length === 0) {
      throw new Error('No valid parts found in the parts SVG file');
    }
    
    // 创建配置
    const config = {
      spacing: req.body.spacing ? parseFloat(req.body.spacing) : 0,
      rotations: req.body.rotations ? parseInt(req.body.rotations) : 4,
      populationSize: req.body.populationSize ? parseInt(req.body.populationSize) : 10,
      mutationRate: req.body.mutationRate ? parseInt(req.body.mutationRate) : 10,
      useHoles: req.body.useHoles === 'true',
      exploreConcave: req.body.exploreConcave === 'true'
    };

    // 创建新任务
    jobs[jobId] = {
      id: jobId,
      binFilePath: binFilePath,
      partsFilePath: partsFilePath,
      bin,
      parts,
      config,
      status: 'created',
      progress: 0,
      result: null,
      createdAt: new Date()
    };

    return res.status(201).json({ 
      jobId, 
      status: 'created',
      bin: {
        id: bin.id,
        type: bin.type
      },
      partsCount: parts.length
    });
  } catch (error) {
    console.error('Error creating job:', error);
    return res.status(500).json({ error: 'Failed to create job: ' + error.message });
  }
});

// Original job creation endpoint - keep for backward compatibility
app.post('/api/jobs', (req, res) => {
  try {
    const jobId = uuidv4();
    const { bin, parts, config } = req.body;
    
    if (!bin || !parts) {
      return res.status(400).json({ error: 'Missing bin or parts data' });
    }

    // Create a new job
    jobs[jobId] = {
      id: jobId,
      bin,
      parts,
      config: config || {},
      status: 'created',
      progress: 0,
      result: null,
      createdAt: new Date()
    };

    return res.status(201).json({ jobId, status: 'created' });
  } catch (error) {
    console.error('Error creating job:', error);
    return res.status(500).json({ error: 'Failed to create job' });
  }
});

app.post('/api/jobs/:jobId/start', async (req, res) => {
  try {
    const { jobId } = req.params;
    const { iterations = 10 } = req.body;
    
    if (!jobs[jobId]) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobs[jobId];
    job.status = 'processing';
    
    // Start nesting in the background
    SVGnest.setConfig(job.config);
    
    // Set up progress callback
    SVGnest.setProgressCallback((progress) => {
      job.progress = progress;
    });
    
    // Run nesting asynchronously
    setTimeout(async () => {
      try {
        const result = await SVGnest.nest(job.bin, job.parts, iterations);
        job.result = result;
        job.status = 'completed';
      } catch (error) {
        job.status = 'failed';
        job.error = error.message;
      }
    }, 0);
    
    return res.json({ jobId, status: job.status });
  } catch (error) {
    console.error('Error starting job:', error);
    return res.status(500).json({ error: 'Failed to start job' });
  }
});

app.get('/api/jobs/:jobId', (req, res) => {
  const { jobId } = req.params;
  
  if (!jobs[jobId]) {
    return res.status(404).json({ error: 'Job not found' });
  }
  
  return res.json(jobs[jobId]);
});

app.get('/api/jobs/:jobId/result', (req, res) => {
  const { jobId } = req.params;
  
  if (!jobs[jobId]) {
    return res.status(404).json({ error: 'Job not found' });
  }
  
  const job = jobs[jobId];
  
  if (job.status !== 'completed') {
    return res.status(400).json({ 
      error: 'Job result not available', 
      status: job.status,
      progress: job.progress
    });
  }
  
  return res.json({
    jobId,
    result: job.result
  });
});

// 新增：返回SVG格式的嵌套结果
app.get('/api/jobs/:jobId/svg', (req, res) => {
  const { jobId } = req.params;
  
  if (!jobs[jobId]) {
    return res.status(404).json({ error: 'Job not found' });
  }
  
  const job = jobs[jobId];
  
  if (job.status !== 'completed') {
    return res.status(400).json({ 
      error: 'Job result not available', 
      status: job.status 
    });
  }
  
  try {
    // 生成SVG
    const svgContent = generateSVG(job.bin, job.parts, job.result);
    
    // 设置响应头
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Content-Disposition', `attachment; filename="nesting-result-${jobId}.svg"`);
    
    // 返回SVG内容
    return res.send(svgContent);
  } catch (error) {
    console.error('Error generating SVG:', error);
    return res.status(500).json({ error: 'Failed to generate SVG' });
  }
});

// SVG生成函数
function generateSVG(bin, parts, result) {
  // Get dimensions from bin
  const binPoints = bin.points || [];
  let minX = Number.MAX_VALUE, minY = Number.MAX_VALUE;
  let maxX = Number.MIN_VALUE, maxY = Number.MIN_VALUE;
  
  binPoints.forEach(point => {
    minX = Math.min(minX, point[0]);
    minY = Math.min(minY, point[1]);
    maxX = Math.max(maxX, point[0]);
    maxY = Math.max(maxY, point[1]);
  });
  
  const width = maxX - minX || 800;
  const height = maxY - minY || 600;
  
  // Create SVG header
  let svgContent = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}">
  <!-- 容器 -->
  <path d="M${binPoints.map(p => `${p[0]},${p[1]}`).join(' L')} Z" fill="#f0f0f0" stroke="#000000" stroke-width="2"/>
  
  <!-- 已放置的零件 -->
  <g id="placed-parts">`;
  
  // Add placed parts
  if (result.placements && Array.isArray(result.placements)) {
    result.placements.forEach(placement => {
      // Find the corresponding part
      const part = parts.find(p => p.id === placement.partId);
      
      if (part && part.points) {
        // Generate SVG from original node if available, otherwise generate from points
        if (part.originalNode) {
          const rotationTransform = placement.rotation ? ` rotate(${placement.rotation})` : '';
          svgContent += `
    <g transform="translate(${placement.x}, ${placement.y})${rotationTransform}">
      ${part.originalNode}
    </g>`;
        } else {
          // Generate path data with rotation and position
          const pathData = generatePathWithTransform(part.points, placement.x, placement.y, placement.rotation);
          
          // Add to SVG with random color
          const randomColor = '#' + Math.floor(Math.random()*16777215).toString(16);
          svgContent += `
    <path d="${pathData}" fill="${randomColor}" stroke="#000000" stroke-width="1" opacity="0.8">
      <title>Part ${placement.partId}</title>
    </path>`;
        }
      }
    });
  }
  
  // Add unplaced parts section
  if (result.unplacedParts && result.unplacedParts.length > 0) {
    svgContent += `
  </g>
  
  <!-- 未放置的零件 -->
  <g id="unplaced-parts" transform="translate(${minX}, ${maxY + 20})">
    <text x="10" y="-5" font-family="Arial" font-size="14">Unplaced Parts:</text>`;
    
    let offsetX = 10;
    const offsetY = 20;
    
    result.unplacedParts.forEach((unplacedPartId, index) => {
      // Find the corresponding part
      const partId = typeof unplacedPartId === 'string' ? unplacedPartId : unplacedPartId.id;
      const part = parts.find(p => p.id === partId);
      
      if (part && part.points) {
        // Calculate part bounds
        let partMinX = Number.MAX_VALUE, partMinY = Number.MAX_VALUE;
        let partMaxX = Number.MIN_VALUE, partMaxY = Number.MIN_VALUE;
        
        part.points.forEach(point => {
          partMinX = Math.min(partMinX, point[0]);
          partMinY = Math.min(partMinY, point[1]);
          partMaxX = Math.max(partMaxX, point[0]);
          partMaxY = Math.max(partMaxY, point[1]);
        });
        
        const partWidth = partMaxX - partMinX;
        const partHeight = partMaxY - partMinY;
        
        // Generate path data
        const pathData = `M${part.points.map(point => 
          `${point[0] - partMinX + offsetX},${point[1] - partMinY + offsetY}`
        ).join(' L')} Z`;
        
        // Add to SVG
        svgContent += `
    <path d="${pathData}" fill="#cccccc" stroke="#000000" stroke-width="1" opacity="0.8">
      <title>Unplaced Part ${partId}</title>
    </path>
    <text x="${offsetX + partWidth/2}" y="${offsetY + partHeight + 15}" font-family="Arial" font-size="10" text-anchor="middle">${partId}</text>`;
        
        // Update offset for next part
        offsetX += partWidth + 20;
      }
    });
  }
  
  // Add utilization info
  svgContent += `
  </g>
  
  <!-- 使用率信息 -->
  <text x="10" y="20" font-family="Arial" font-size="14" font-weight="bold">
    Material Utilization: ${(result.utilization * 100).toFixed(2)}%
  </text>
</svg>`;

  return svgContent;
}

// Generate SVG path with transform
function generatePathWithTransform(points, translateX, translateY, rotation) {
  if (!points || points.length === 0) return '';
  
  const transformedPoints = points.map(point => {
    const [x, y] = point;
    
    // Apply rotation if needed
    let newX = x;
    let newY = y;
    
    if (rotation) {
      const rad = rotation * Math.PI / 180;
      newX = x * Math.cos(rad) - y * Math.sin(rad);
      newY = x * Math.sin(rad) + y * Math.cos(rad);
    }
    
    // Apply translation
    newX += translateX;
    newY += translateY;
    
    return `${newX},${newY}`;
  });
  
  return `M${transformedPoints.join(' L')} Z`;
}

app.get('/api/jobs', (req, res) => {
  const jobList = Object.values(jobs).map(job => ({
    id: job.id,
    status: job.status,
    progress: job.progress,
    createdAt: job.createdAt
  }));
  
  return res.json(jobList);
});

// Start server
app.listen(PORT, () => {
  console.log(`SVGnest API server running on port ${PORT}`);
});
