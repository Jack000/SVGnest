// Matrix operations for SVG transformations

class Matrix {
  constructor(a, b, c, d, e, f) {
    this.a = a !== undefined ? a : 1;
    this.b = b || 0;
    this.c = c || 0;
    this.d = d !== undefined ? d : 1;
    this.e = e || 0;
    this.f = f || 0;
  }
  
  // Matrix multiplication
  multiply(matrix) {
    const a = this.a * matrix.a + this.c * matrix.b;
    const c = this.a * matrix.c + this.c * matrix.d;
    const e = this.a * matrix.e + this.c * matrix.f + this.e;
    
    const b = this.b * matrix.a + this.d * matrix.b;
    const d = this.b * matrix.c + this.d * matrix.d;
    const f = this.b * matrix.e + this.d * matrix.f + this.f;
    
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.e = e;
    this.f = f;
    
    return this;
  }
  
  // Apply matrix to point
  transformPoint(x, y) {
    return {
      x: x * this.a + y * this.c + this.e,
      y: x * this.b + y * this.d + this.f
    };
  }
  
  // Create rotation matrix
  static rotate(angle) {
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return new Matrix(cos, sin, -sin, cos, 0, 0);
  }
  
  // Create translation matrix
  static translate(x, y) {
    return new Matrix(1, 0, 0, 1, x, y);
  }
  
  // Create scaling matrix
  static scale(sx, sy) {
    return new Matrix(sx, 0, 0, sy, 0, 0);
  }
}

export { Matrix };
