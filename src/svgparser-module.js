import { DOMParser, XMLSerializer } from 'xmldom';
import GeometryUtil from './geometryutil-module.js';
import { Matrix } from './matrix-module.js';

class SvgParser {
  constructor() {
    // the SVG document
    this.svg = null;
    
    // the top level SVG element of the SVG document
    this.svgRoot = null;
    
    this.allowedElements = ['svg','circle','ellipse','path','polygon','polyline','rect', 'line'];
        
    this.conf = {
      tolerance: 2, // max bound for bezier->line segment conversion, in native SVG units
      toleranceSvg: 0.005 // fudge factor for browser inaccuracy in SVG unit handling
    }; 
  }
  
  config(config) {
    this.conf.tolerance = config.tolerance;
    return this;
  }
  
  load(svgString) {
    if(!svgString || typeof svgString !== 'string') {
      throw Error('invalid SVG string');
    }
          
    const parser = new DOMParser();
    const svg = parser.parseFromString(svgString, "image/svg+xml");
    
    this.svgRoot = false;
    
    if(svg) {
      this.svg = svg;
      
      for(let i=0; i<svg.childNodes.length; i++) {
        // svg document may start with comments or text nodes
        const child = svg.childNodes[i];
        if(child.tagName && child.tagName == 'svg') {
          this.svgRoot = child;
          break;
        }
      }
    } else {
      throw new Error("Failed to parse SVG string");
    }

    if(!this.svgRoot) {
      throw new Error("SVG has no children");
    }
    
    return this.svgRoot;
  }
  
  // use the utility functions in this class to prepare the svg for CAD-CAM/nest related operations
  cleanInput() {
    // apply any transformations, so that all path positions etc will be in the same coordinate space
    this.applyTransform(this.svgRoot);
    
    // remove any g elements and bring all elements to the top level
    this.flatten(this.svgRoot);
    
    // remove any non-contour elements like text
    this.filter(this.allowedElements);
    
    // split any compound paths into individual path elements
    this.recurse(this.svgRoot, this.splitPath);
    
    return this.svgRoot;
  }
  
  // return style node, if any
  getStyle() {
    if(!this.svgRoot) {
      return false;
    }
    for(let i=0; i<this.svgRoot.childNodes.length; i++) {
      const el = this.svgRoot.childNodes[i];
      if(el.tagName == 'style') {
        return el;
      }
    }
    
    return false;
  }
  
  // Import the rest of the SVG parser methods here...
  // This is a placeholder for brevity - you would need to port all the SVG parser methods
  // from svgparser.js to work with Node.js DOM implementation
  
  // For example:
  pathToAbsolute(path) {
    // Implementation of path to absolute coordinates conversion
  }
  
  transformParse(transformString) {
    // Implementation of transform parsing
  }
  
  applyTransform(element, globalTransform) {
    // Implementation of transform application
  }
  
  flatten(element) {
    // Implementation of SVG flattening
  }
  
  filter(whitelist, element) {
    // Implementation of SVG filtering
  }
  
  splitPath(path) {
    // Implementation of path splitting
  }
  
  recurse(element, func) {
    // Implementation of recursion
  }
  
  // return a polygon from the given SVG element in the form of an array of points
  polygonify(element) {
    let poly = [];
    
    if (!element || !element.tagName) {
      console.log('SVGParser: Element is null or has no tagName');
      return poly;
    }

    console.log(`SVGParser: Polygonify element with tag ${element.tagName}`);
    
    try {
      switch(element.tagName.toLowerCase()) {
        case 'polygon':
        case 'polyline':
          const points = element.getAttribute('points');
          if (!points) {
            console.log('SVGParser: No points attribute found on polygon/polyline');
            return poly;
          }
          
          const pointPairs = points.trim().split(/\s+|,/);
          for (let i = 0; i < pointPairs.length; i += 2) {
            if (pointPairs[i] && pointPairs[i+1]) {
              poly.push({ 
                x: parseFloat(pointPairs[i]), 
                y: parseFloat(pointPairs[i+1]) 
              });
            }
          }
          break;
          
        case 'rect':
          const x = parseFloat(element.getAttribute('x') || 0);
          const y = parseFloat(element.getAttribute('y') || 0);
          const width = parseFloat(element.getAttribute('width'));
          const height = parseFloat(element.getAttribute('height'));
          
          if (isNaN(width) || isNaN(height)) {
            console.log('SVGParser: Invalid rectangle dimensions');
            return [];
          }
          
          console.log(`SVGParser: Rectangle with x=${x}, y=${y}, width=${width}, height=${height}`);
          
          // Create four corners of the rectangle
          poly.push({ x: x, y: y });
          poly.push({ x: x + width, y: y });
          poly.push({ x: x + width, y: y + height });
          poly.push({ x: x, y: y + height });
          
          // Close the polygon by repeating the first point
          poly.push({ x: x, y: y });
          break;
          
        case 'circle':
          const cx = parseFloat(element.getAttribute('cx'));
          const cy = parseFloat(element.getAttribute('cy'));
          const radius = parseFloat(element.getAttribute('r'));
          
          if (isNaN(cx) || isNaN(cy) || isNaN(radius)) {
            console.error('Invalid circle attributes:', element);
            return [];
          }
          
          // approximate circle with points
          const numPoints = Math.max(Math.ceil(2 * Math.PI * radius / this.conf.tolerance), 8);
          for (let i = 0; i < numPoints; i++) {
            const angle = (i / numPoints) * 2 * Math.PI;
            poly.push({
              x: cx + radius * Math.cos(angle),
              y: cy + radius * Math.sin(angle)
            });
          }
          break;
          
        case 'ellipse':
          const ecx = parseFloat(element.getAttribute('cx'));
          const ecy = parseFloat(element.getAttribute('cy'));
          const rx = parseFloat(element.getAttribute('rx'));
          const ry = parseFloat(element.getAttribute('ry'));
          
          if (isNaN(ecx) || isNaN(ecy) || isNaN(rx) || isNaN(ry)) {
            console.error('Invalid ellipse attributes:', element);
            return [];
          }
          
          // approximate ellipse with points
          const maxRadius = Math.max(rx, ry);
          const eNumPoints = Math.max(Math.ceil(2 * Math.PI * maxRadius / this.conf.tolerance), 8);
          for (let i = 0; i < eNumPoints; i++) {
            const angle = (i / eNumPoints) * 2 * Math.PI;
            poly.push({
              x: ecx + rx * Math.cos(angle),
              y: ecy + ry * Math.sin(angle)
            });
          }
          break;
          
        case 'path':
          // Simple path parsing (for demonstration purposes)
          // In a real implementation, this would handle all SVG path commands
          const d = element.getAttribute('d');
          if (!d) return [];
          
          // For now we'll just handle simple rect paths like "M0,0 H100 V100 H0 Z"
          if (d.includes('M') && d.includes('H') && d.includes('V') && d.includes('Z')) {
            const parts = d.split(/\s+|,/);
            const commands = [];
            
            for (let i = 0; i < parts.length; i++) {
              if (parts[i] && ['M', 'L', 'H', 'V', 'Z'].includes(parts[i])) {
                commands.push({
                  cmd: parts[i],
                  values: []
                });
              } else if (parts[i] && !isNaN(parseFloat(parts[i])) && commands.length > 0) {
                commands[commands.length - 1].values.push(parseFloat(parts[i]));
              }
            }
            
            let currentX = 0, currentY = 0;
            commands.forEach(cmd => {
              switch (cmd.cmd) {
                case 'M':
                  if (cmd.values.length >= 2) {
                    currentX = cmd.values[0];
                    currentY = cmd.values[1];
                    poly.push({ x: currentX, y: currentY });
                  }
                  break;
                case 'L':
                  if (cmd.values.length >= 2) {
                    currentX = cmd.values[0];
                    currentY = cmd.values[1];
                    poly.push({ x: currentX, y: currentY });
                  }
                  break;
                case 'H':
                  if (cmd.values.length >= 1) {
                    currentX = cmd.values[0];
                    poly.push({ x: currentX, y: currentY });
                  }
                  break;
                case 'V':
                  if (cmd.values.length >= 1) {
                    currentY = cmd.values[0];
                    poly.push({ x: currentX, y: currentY });
                  }
                  break;
              }
            });
          }
          break;
          
        case 'line':
          const x1 = parseFloat(element.getAttribute('x1') || 0);
          const y1 = parseFloat(element.getAttribute('y1') || 0);
          const x2 = parseFloat(element.getAttribute('x2') || 0);
          const y2 = parseFloat(element.getAttribute('y2') || 0);
          
          poly.push({ x: x1, y: y1 });
          poly.push({ x: x2, y: y2 });
          break;
          
        default:
          console.log(`SVGParser: Unsupported element type: ${element.tagName}`);
      }
    } catch (error) {
      console.error('SVGParser: Error in polygonify:', error);
    }
    
    // Remove duplicates
    if (poly.length > 1) {
      // Check if first and last points are the same (closed polygon)
      const first = poly[0];
      const last = poly[poly.length - 1];
      if (Math.abs(first.x - last.x) < this.conf.toleranceSvg && 
          Math.abs(first.y - last.y) < this.conf.toleranceSvg) {
        poly.pop(); // Remove last point as it's a duplicate
      }
    }
    
    console.log(`SVGParser: Returning polygon with ${poly.length} points`);
    return poly;
  }
}

export default SvgParser;
