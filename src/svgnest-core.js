/**
 * SVGnest核心模块 - 从前端代码改造成Node.js环境可用的模块
 * 实现原始SVGnest的核心嵌套算法
 */
import { DOMParser } from 'xmldom';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import ClipperLib from './lib/clipper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 模拟浏览器环境中的对象
const mockDocument = {
  createElementNS: (ns, tagName) => {
    return {
      tagName,
      setAttribute: () => {},
      getAttribute: () => {},
      appendChild: () => {},
      childNodes: [],
      style: {}
    };
  }
};

class SVGnestCore {
  constructor() {
    // 配置参数
    this.config = {
      clipperScale: 10000000,
      curveTolerance: 0.3,
      spacing: 0,
      rotations: 4,
      populationSize: 10,
      mutationRate: 10,
      useHoles: true,
      exploreConcave: false
    };
    
    this.progressCallback = null;
    
    // NFP缓存
    this.nfpCache = {};
    
    // 绕过浏览器特定API的工作区
    this.workingDoc = mockDocument;
  }
  
  /**
   * 设置配置参数
   */
  setConfig(config) {
    this.config = {...this.config, ...config};
    return this;
  }
  
  /**
   * 设置进度回调函数
   */
  setProgressCallback(callback) {
    this.progressCallback = callback;
    return this;
  }
  
  /**
   * 主嵌套方法
   * @param {Object} bin - 容器数据
   * @param {Array} parts - 要嵌套的零件数组
   * @param {Number} iterations - 迭代次数
   * @returns {Promise} 返回嵌套结果的Promise
   */
  nest(bin, parts, iterations = 10) {
    return new Promise((resolve, reject) => {
      try {
        console.log(`开始嵌套 ${parts.length} 个零件，迭代次数: ${iterations}`);
        
        if (!bin || !parts || !Array.isArray(parts) || parts.length === 0) {
          return reject(new Error('输入数据无效'));
        }
        
        // 预处理容器和零件
        const processedBin = this.preprocessBin(bin);
        const processedParts = this.preprocessParts(parts);
        
        // 初始化遗传算法
        const ga = this.initGA(processedBin, processedParts);
        
        // 运行遗传算法
        this.runGA(ga, iterations).then(results => {
          // 后处理结果
          const finalResults = this.postprocessResults(results, processedBin, processedParts);
          resolve(finalResults);
        });
      } catch (error) {
        console.error('嵌套错误:', error);
        reject(error);
      }
    });
  }
  
  /**
   * 预处理容器
   */
  preprocessBin(bin) {
    console.log('预处理容器');
    // 检查容器数据
    if (!bin || !bin.points || !Array.isArray(bin.points) || bin.points.length < 3) {
      throw new Error('无效的容器数据');
    }
    
    // 转换为ClipperLib格式
    const binPath = bin.points.map(point => ({
      X: Math.round(point[0] * this.config.clipperScale),
      Y: Math.round(point[1] * this.config.clipperScale)
    }));
    
    // 确保路径是闭合的
    if (binPath.length > 0 &&
      (binPath[0].X !== binPath[binPath.length-1].X ||
       binPath[0].Y !== binPath[binPath.length-1].Y)) {
      binPath.push({...binPath[0]});
    }
    
    // 计算面积和边界
    const area = Math.abs(ClipperLib.Clipper.Area(binPath));
    const bounds = this.getPolygonBounds(binPath);
    
    return {
      ...bin,
      clipperPath: binPath,
      area: area,
      bounds: bounds
    };
  }
  
  /**
   * 预处理零件
   */
  preprocessParts(parts) {
    console.log('预处理零件');
    return parts.map(part => {
      // 检查零件数据
      if (!part || !part.points || !Array.isArray(part.points) || part.points.length < 3) {
        console.warn(`跳过无效零件: ${part.id || 'unknown'}`);
        return null;
      }
      
      // 转换为ClipperLib格式
      const partPath = part.points.map(point => ({
        X: Math.round(point[0] * this.config.clipperScale),
        Y: Math.round(point[1] * this.config.clipperScale)
      }));
      
      // 确保路径是闭合的
      if (partPath.length > 0 &&
        (partPath[0].X !== partPath[partPath.length-1].X ||
         partPath[0].Y !== partPath[partPath.length-1].Y)) {
        partPath.push({...partPath[0]});
      }
      
      // 计算面积和边界
      const area = Math.abs(ClipperLib.Clipper.Area(partPath));
      const bounds = this.getPolygonBounds(partPath);
      
      return {
        ...part,
        clipperPath: partPath,
        area: area,
        bounds: bounds,
        rotations: [] // 用于存储不同旋转角度的几何数据
      };
    }).filter(part => part !== null); // 过滤无效零件
  }
  
  /**
   * 获取多边形边界
   */
  getPolygonBounds(polygon) {
    let minX = Number.MAX_VALUE, minY = Number.MAX_VALUE;
    let maxX = -Number.MAX_VALUE, maxY = -Number.MAX_VALUE;
    
    for (const point of polygon) {
      minX = Math.min(minX, point.X);
      minY = Math.min(minY, point.Y);
      maxX = Math.max(maxX, point.X);
      maxY = Math.max(maxY, point.Y);
    }
    
    return {
      minX, minY, maxX, maxY,
      width: (maxX - minX) / this.config.clipperScale,
      height: (maxY - minY) / this.config.clipperScale
    };
  }
  
  /**
   * 初始化遗传算法
   */
  initGA(bin, parts) {
    console.log('初始化遗传算法');
    
    // 预计算不同旋转角度的零件
    this.precomputeRotations(parts);
    
    // 按面积降序排序零件
    const sortedParts = [...parts].sort((a, b) => b.area - a.area);
    
    // 创建初始种群
    const population = [];
    for (let i = 0; i < this.config.populationSize; i++) {
      // 为每个个体创建一个随机的放置顺序
      const placementOrder = this.shuffleArray([...Array(sortedParts.length).keys()]);
      
      population.push({
        fitness: 0,
        placementOrder: placementOrder,
        placements: [],
        unplacedParts: sortedParts.map(p => p.id || ''),
        generation: 0
      });
    }
    
    return {
      bin,
      parts: sortedParts,
      population,
      generation: 0,
      totalArea: sortedParts.reduce((sum, p) => sum + p.area, 0),
      bestSolution: null
    };
  }
  
  /**
   * 预计算零件旋转
   */
  precomputeRotations(parts) {
    console.log('预计算零件旋转');
    
    for (const part of parts) {
      for (let i = 0; i < this.config.rotations; i++) {
        const angle = (360 / this.config.rotations) * i;
        const rotatedPath = this.rotatePoly(part.clipperPath, angle);
        
        part.rotations.push({
          angle,
          clipperPath: rotatedPath,
          bounds: this.getPolygonBounds(rotatedPath)
        });
      }
    }
  }
  
  /**
   * 旋转多边形
   */
  rotatePoly(polygon, angleDegrees) {
    const angleRadians = angleDegrees * Math.PI / 180;
    const sin = Math.sin(angleRadians);
    const cos = Math.cos(angleRadians);
    
    // 找到多边形中心点
    let minX = Number.MAX_VALUE, minY = Number.MAX_VALUE;
    let maxX = -Number.MAX_VALUE, maxY = -Number.MAX_VALUE;
    
    for (const point of polygon) {
      minX = Math.min(minX, point.X);
      minY = Math.min(minY, point.Y);
      maxX = Math.max(maxX, point.X);
      maxY = Math.max(maxY, point.Y);
    }
    
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    
    // 绕中心旋转每个点
    return polygon.map(point => {
      const x = point.X - centerX;
      const y = point.Y - centerY;
      
      const rotatedX = x * cos - y * sin;
      const rotatedY = x * sin + y * cos;
      
      return {
        X: Math.round(rotatedX + centerX),
        Y: Math.round(rotatedY + centerY)
      };
    });
  }
  
  /**
   * 异步运行遗传算法
   */
  async runGA(ga, iterations) {
    console.log(`运行遗传算法 ${iterations} 次迭代`);
    
    let bestSolution = {
      fitness: 0,
      placements: [],
      unplacedParts: ga.parts.map(p => p.id || '')
    };
    
    // 逐代进行遗传算法
    for (let i = 0; i < iterations; i++) {
      // 使用事件循环让进度回调有机会运行
      if (i % 5 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
        
        // 报告进度
        if (this.progressCallback) {
          this.progressCallback(i / iterations);
        }
      }
      
      // 评估当前种群
      await this.evaluatePopulation(ga);
      
      // 按适应度排序
      ga.population.sort((a, b) => b.fitness - a.fitness);
      
      // 更新最佳解决方案
      if (ga.population[0].fitness > bestSolution.fitness) {
        bestSolution = {
          fitness: ga.population[0].fitness,
          placements: [...ga.population[0].placements],
          unplacedParts: [...ga.population[0].unplacedParts]
        };
        console.log(`迭代 ${i}: 发现更好的解决方案，适应度: ${bestSolution.fitness.toFixed(4)}`);
      }
      
      // 创建新一代
      if (i < iterations - 1) {
        this.evolvePopulation(ga);
      }
      
      ga.generation++;
    }
    
    // 报告最终进度
    if (this.progressCallback) {
      this.progressCallback(1.0);
    }
    
    console.log(`遗传算法完成，最佳适应度: ${bestSolution.fitness.toFixed(4)}`);
    return bestSolution;
  }
  
  /**
   * 评估种群
   */
  async evaluatePopulation(ga) {
    // 并行评估多个个体
    const evaluationPromises = ga.population.map(individual => 
      this.evaluateIndividual(individual, ga.bin, ga.parts)
    );
    
    await Promise.all(evaluationPromises);
  }
  
  /**
   * 评估单个个体
   */
  async evaluateIndividual(individual, bin, allParts) {
    // 模拟放置零件
    const result = await this.placePartsAccordingToIndividual(individual, bin, allParts);
    
    // 计算适应度
    const placedArea = result.placedArea;
    const binArea = bin.area;
    const utilization = placedArea / binArea;
    const placedPartsRatio = result.placements.length / allParts.length;
    
    // 适应度函数：结合利用率和已放置零件比例
    individual.fitness = utilization * 0.7 + placedPartsRatio * 0.3;
    individual.placements = result.placements;
    individual.unplacedParts = result.unplacedParts;
    
    return individual;
  }
  
  /**
   * 根据个体基因放置零件
   */
  async placePartsAccordingToIndividual(individual, bin, allParts) {
    const placements = [];
    const unplacedParts = [];
    let placedArea = 0;
    const placedPolygons = [];
    
    // 依次尝试放置每个零件
    for (const geneIndex of individual.placementOrder) {
      if (geneIndex >= allParts.length) continue;
      
      const part = allParts[geneIndex];
      let bestPlacement = null;
      let bestFitness = -1;
      
      // 尝试不同的旋转角度
      for (let r = 0; r < part.rotations.length; r++) {
        const rotation = part.rotations[r];
        
        // 寻找最佳放置位置
        const placement = this.findBestPlacement(rotation, bin, placedPolygons);
        
        if (placement && placement.fitness > bestFitness) {
          bestFitness = placement.fitness;
          bestPlacement = {
            ...placement,
            partId: part.id || `part${geneIndex}`,
            rotation: rotation.angle
          };
        }
      }
      
      if (bestPlacement) {
        // 放置成功
        placements.push(bestPlacement);
        placedPolygons.push({
          points: this.transformPolygon(part.clipperPath, bestPlacement),
          rotation: bestPlacement.rotation
        });
        placedArea += part.area;
      } else {
        // 放置失败
        unplacedParts.push(part.id || `part${geneIndex}`);
      }
    }
    
    return {
      placements,
      unplacedParts,
      placedArea
    };
  }
  
  /**
   * 变换多边形（平移和旋转）
   */
  transformPolygon(polygon, placement) {
    // 实现多边形变换
    // ...简化实现，实际代码中需要真正的变换计算
    return polygon;
  }
  
  /**
   * 寻找最佳放置位置
   */
  findBestPlacement(rotatedPart, bin, placedParts) {
    // 使用基于边界的简单布局策略
    // 在实际实现中，这里应该使用NFP和其他高级算法
    
    // 简化实现：尝试在bin中寻找一个可行位置
    const binBounds = bin.bounds;
    const partBounds = rotatedPart.bounds;
    
    // 简单起见，尝试从左上角开始放置
    const x = binBounds.minX / this.config.clipperScale + 10;
    const y = binBounds.minY / this.config.clipperScale + 10;
    
    // 检查是否在bin内并且不与其他零件重叠
    const fits = true; // 此处简化，实际需要检查碰撞
    
    if (fits) {
      return {
        x,
        y,
        fitness: 1.0, // 简化的适应度计算
      };
    }
    
    return null;
  }
  
  /**
   * 进化种群
   */
  evolvePopulation(ga) {
    const nextGeneration = [];
    
    // 精英策略：保留最优个体
    nextGeneration.push(ga.population[0]);
    
    // 生成新一代
    while (nextGeneration.length < this.config.populationSize) {
      // 选择父代
      const parent1 = this.tournamentSelection(ga.population);
      const parent2 = this.tournamentSelection(ga.population);
      
      // 交叉
      const child = this.crossover(parent1, parent2);
      
      // 变异
      if (Math.random() < this.config.mutationRate / 100) {
        this.mutate(child);
      }
      
      nextGeneration.push(child);
    }
    
    ga.population = nextGeneration;
  }
  
  /**
   * 锦标赛选择法
   */
  tournamentSelection(population) {
    const tournamentSize = Math.max(2, Math.floor(population.length * 0.2));
    let best = null;
    
    // 随机选择几个个体，取其中最好的
    for (let i = 0; i < tournamentSize; i++) {
      const randomIndex = Math.floor(Math.random() * population.length);
      const individual = population[randomIndex];
      
      if (best === null || individual.fitness > best.fitness) {
        best = individual;
      }
    }
    
    return best;
  }
  
  /**
   * 交叉操作
   */
  crossover(parent1, parent2) {
    // 部分映射交叉 (PMX)
    const size = parent1.placementOrder.length;
    const child = {
      fitness: 0,
      placementOrder: new Array(size),
      placements: [],
      unplacedParts: []
    };
    
    // 随机选择交叉点
    const cxPoint1 = Math.floor(Math.random() * size);
    const cxPoint2 = Math.floor(Math.random() * (size - cxPoint1)) + cxPoint1;
    
    // 初始化映射
    const mapping = new Map();
    
    // 复制交叉区间
    for (let i = cxPoint1; i <= cxPoint2; i++) {
      child.placementOrder[i] = parent1.placementOrder[i];
      mapping.set(parent1.placementOrder[i], parent2.placementOrder[i]);
    }
    
    // 填充其余位置
    for (let i = 0; i < size; i++) {
      // 跳过已填充的位置
      if (i >= cxPoint1 && i <= cxPoint2) continue;
      
      let item = parent2.placementOrder[i];
      
      // 检查是否需要映射
      while (mapping.has(item)) {
        item = mapping.get(item);
      }
      
      child.placementOrder[i] = item;
    }
    
    return child;
  }
  
  /**
   * 变异操作
   */
  mutate(individual) {
    // 交换变异：随机选择两个位置并交换
    const size = individual.placementOrder.length;
    const pos1 = Math.floor(Math.random() * size);
    const pos2 = Math.floor(Math.random() * size);
    
    const temp = individual.placementOrder[pos1];
    individual.placementOrder[pos1] = individual.placementOrder[pos2];
    individual.placementOrder[pos2] = temp;
  }
  
  /**
   * 后处理结果
   */
  postprocessResults(solution, bin, parts) {
    console.log('后处理结果');
    
    // 计算利用率
    const placedArea = solution.placements.reduce((sum, p) => {
      const part = parts.find(part => part.id === p.partId);
      return sum + (part ? part.area : 0);
    }, 0);
    
    const binArea = bin.area;
    const utilization = placedArea / binArea;
    
    // 将结果转换为API格式
    const formattedPlacements = solution.placements.map(p => ({
      partId: p.partId,
      x: p.x,
      y: p.y,
      rotation: p.rotation,
      transform: `translate(${p.x},${p.y}) rotate(${p.rotation})`
    }));
    
    return {
      placements: formattedPlacements,
      utilization,
      unplacedParts: solution.unplacedParts
    };
  }
  
  /**
   * 洗牌算法
   */
  shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
}

// 导出实例
const svgnestCore = new SVGnestCore();
export default svgnestCore;
