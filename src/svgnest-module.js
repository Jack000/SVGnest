/**
 * SVGnest module
 * 适配器，使用核心模块并提供简化的API接口
 */
import svgnestCore from './svgnest-core.js';

class SVGnestModule {
  constructor() {
    // Default configuration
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
  }
  
  setConfig(config) {
    this.config = { ...this.config, ...config };
    svgnestCore.setConfig(this.config);
    return this;
  }
  
  setProgressCallback(callback) {
    this.progressCallback = callback;
    svgnestCore.setProgressCallback(callback);
    return this;
  }
  
  /**
   * 主嵌套函数
   * @param {Object} bin - The bin container data
   * @param {Array} parts - Array of parts to nest
   * @param {Number} iterations - Number of GA iterations to run
   * @returns {Promise} - Promise resolving to the nesting results
   */
  nest(bin, parts, iterations = 10) {
    console.log(`调用嵌套功能，零件数量: ${parts.length}, 迭代次数: ${iterations}`);
    return svgnestCore.nest(bin, parts, iterations);
  }
}

// Create singleton instance
const svgNestInstance = new SVGnestModule();
export default svgNestInstance;
