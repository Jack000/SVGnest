import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 项目根目录
const projectRoot = path.resolve(__dirname, '..');
const examplesDir = path.resolve(projectRoot, 'examples');

// 确保examples目录存在
async function ensureDirectoryExists(dirPath) {
  try {
    await fs.access(dirPath);
  } catch (error) {
    console.log(`创建目录: ${dirPath}`);
    await fs.mkdir(dirPath, { recursive: true });
  }
}

// bin.svg 文件内容
const binSvgContent = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <!-- 容器 (矩形) -->
  <rect x="0" y="0" width="800" height="600" fill="none" stroke="black" stroke-width="2" />
</svg>`;

// parts.svg 文件内容
const partsSvgContent = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <!-- 零件1 (矩形) -->
  <rect x="50" y="50" width="100" height="100" fill="none" stroke="black" />
  
  <!-- 零件2 (矩形) -->
  <rect x="200" y="50" width="200" height="50" fill="none" stroke="black" />
  
  <!-- 零件3 (圆形) -->
  <circle cx="500" cy="100" r="50" fill="none" stroke="black" />
  
  <!-- 零件4 (椭圆) -->
  <ellipse cx="650" cy="100" rx="70" ry="40" fill="none" stroke="black" />
  
  <!-- 零件5 (多边形) -->
  <polygon points="100,200 150,250 100,300 50,250" fill="none" stroke="black" />
  
  <!-- 零件6 (路径) -->
  <path d="M300,200 L350,200 L350,300 L250,300 Z" fill="none" stroke="black" />
</svg>`;

async function init() {
  try {
    // 确保目录存在
    await ensureDirectoryExists(examplesDir);
    
    // 写入示例SVG文件
    const binSvgPath = path.join(examplesDir, 'bin.svg');
    const partsSvgPath = path.join(examplesDir, 'parts.svg');
    
    console.log(`创建bin.svg文件: ${binSvgPath}`);
    await fs.writeFile(binSvgPath, binSvgContent);
    
    console.log(`创建parts.svg文件: ${partsSvgPath}`);
    await fs.writeFile(partsSvgPath, partsSvgContent);
    
    console.log('示例文件初始化完成');
  } catch (error) {
    console.error('初始化示例文件时出错:', error);
  }
}

init();
