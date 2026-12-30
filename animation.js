(function () {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (motion.matches) return;
        // Matrix utilities
        const Mat4 = {
            create: () => new Float32Array([
                1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1
            ]),
            perspective: (fov, aspect, near, far) => {
                const f = 1.0 / Math.tan(fov / 2);
                const nf = 1 / (near - far);
                return new Float32Array([
                    f / aspect, 0, 0, 0,
                    0, f, 0, 0,
                    0, 0, (far + near) * nf, -1,
                    0, 0, 2 * far * near * nf, 0
                ]);
            },
            multiply: (a, b) => {
                const out = new Float32Array(16);
                for (let i = 0; i < 4; i++) {
                    for (let j = 0; j < 4; j++) {
                        out[i * 4 + j] = 
                            a[i * 4 + 0] * b[0 * 4 + j] +
                            a[i * 4 + 1] * b[1 * 4 + j] +
                            a[i * 4 + 2] * b[2 * 4 + j] +
                            a[i * 4 + 3] * b[3 * 4 + j];
                    }
                }
                return out;
            },
            translate: (m, v) => {
                const out = Mat4.create();
                for (let i = 0; i < 12; i++) out[i] = m[i];
                out[12] = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12];
                out[13] = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13];
                out[14] = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14];
                out[15] = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15];
                return out;
            },
            rotateY: (m, angle) => {
                const c = Math.cos(angle), s = Math.sin(angle);
                const rot = new Float32Array([
                    c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1
                ]);
                return Mat4.multiply(m, rot);
            },
            rotateX: (m, angle) => {
                const c = Math.cos(angle), s = Math.sin(angle);
                const rot = new Float32Array([
                    1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1
                ]);
                return Mat4.multiply(m, rot);
            },
            invert: (m) => {
                const out = new Float32Array(16);
                const inv = new Float32Array(16);
                inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
                inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
                inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
                inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
                inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
                inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
                inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
                inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
                inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
                inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
                inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
                inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
                inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
                inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
                inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
                inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];
                let det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
                if (det === 0) return null;
                det = 1.0 / det;
                for (let i = 0; i < 16; i++) out[i] = inv[i] * det;
                return out;
            }
        };

        const Vec3 = {
            create: (x=0, y=0, z=0) => new Float32Array([x, y, z]),
            subtract: (a, b) => new Float32Array([a[0]-b[0], a[1]-b[1], a[2]-b[2]]),
            add: (a, b) => new Float32Array([a[0]+b[0], a[1]+b[1], a[2]+b[2]]),
            scale: (v, s) => new Float32Array([v[0]*s, v[1]*s, v[2]*s]),
            length: (v) => Math.sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]),
            normalize: (v) => {
                const len = Vec3.length(v);
                return len > 0 ? Vec3.scale(v, 1/len) : Vec3.create();
            },
            distance: (a, b) => Vec3.length(Vec3.subtract(a, b)),
            lerp: (a, b, t) => Vec3.add(Vec3.scale(a, 1-t), Vec3.scale(b, t)),
            cross: (a, b) => new Float32Array([
                a[1]*b[2] - a[2]*b[1],
                a[2]*b[0] - a[0]*b[2],
                a[0]*b[1] - a[1]*b[0]
            ]),
            dot: (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
        };

        // Simplex noise implementation
        const Noise = {
            perm: new Uint8Array(512),
            grad3: [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]],
            init: () => {
                const p = new Uint8Array(256);
                for (let i = 0; i < 256; i++) p[i] = i;
                for (let i = 255; i > 0; i--) {
                    const r = Math.floor(Math.random() * (i + 1));
                    [p[i], p[r]] = [p[r], p[i]];
                }
                for (let i = 0; i < 512; i++) Noise.perm[i] = p[i & 255];
            },
            dot: (g, x, y, z) => g[0]*x + g[1]*y + g[2]*z,
            noise: (xin, yin, zin) => {
                const F3 = 1.0/3.0, G3 = 1.0/6.0;
                let s = (xin+yin+zin)*F3;
                let i = Math.floor(xin+s), j = Math.floor(yin+s), k = Math.floor(zin+s);
                let t = (i+j+k)*G3;
                let X0 = i-t, Y0 = j-t, Z0 = k-t;
                let x0 = xin-X0, y0 = yin-Y0, z0 = zin-Z0;
                let i1, j1, k1, i2, j2, k2;
                if (x0 >= y0) {
                    if (y0 >= z0) { i1=1; j1=0; k1=0; i2=1; j2=1; k2=0; }
                    else if (x0 >= z0) { i1=1; j1=0; k1=0; i2=1; j2=0; k2=1; }
                    else { i1=0; j1=0; k1=1; i2=1; j2=0; k2=1; }
                } else {
                    if (y0 < z0) { i1=0; j1=0; k1=1; i2=0; j2=1; k2=1; }
                    else if (x0 < z0) { i1=0; j1=1; k1=0; i2=0; j2=1; k2=1; }
                    else { i1=0; j1=1; k1=0; i2=1; j2=1; k2=0; }
                }
                let x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
                let x2 = x0 - i2 + 2.0*G3, y2 = y0 - j2 + 2.0*G3, z2 = z0 - k2 + 2.0*G3;
                let x3 = x0 - 1.0 + 3.0*G3, y3 = y0 - 1.0 + 3.0*G3, z3 = z0 - 1.0 + 3.0*G3;
                let ii = i & 255, jj = j & 255, kk = k & 255;
                let gi0 = Noise.perm[ii+Noise.perm[jj+Noise.perm[kk]]] % 12;
                let gi1 = Noise.perm[ii+i1+Noise.perm[jj+j1+Noise.perm[kk+k1]]] % 12;
                let gi2 = Noise.perm[ii+i2+Noise.perm[jj+j2+Noise.perm[kk+k2]]] % 12;
                let gi3 = Noise.perm[ii+1+Noise.perm[jj+1+Noise.perm[kk+1]]] % 12;
                let t0 = 0.6 - x0*x0 - y0*y0 - z0*z0;
                let n0 = t0 < 0 ? 0.0 : (t0 *= t0, t0 * t0 * Noise.dot(Noise.grad3[gi0], x0, y0, z0));
                let t1 = 0.6 - x1*x1 - y1*y1 - z1*z1;
                let n1 = t1 < 0 ? 0.0 : (t1 *= t1, t1 * t1 * Noise.dot(Noise.grad3[gi1], x1, y1, z1));
                let t2 = 0.6 - x2*x2 - y2*y2 - z2*z2;
                let n2 = t2 < 0 ? 0.0 : (t2 *= t2, t2 * t2 * Noise.dot(Noise.grad3[gi2], x2, y2, z2));
                let t3 = 0.6 - x3*x3 - y3*y3 - z3*z3;
                let n3 = t3 < 0 ? 0.0 : (t3 *= t3, t3 * t3 * Noise.dot(Noise.grad3[gi3], x3, y3, z3));
                return 32.0 * (n0 + n1 + n2 + n3);
            },
            fbm: (x, y, z, time) => {
                let value = 0, amplitude = 0.5, frequency = 1;
                for (let i = 0; i < 3; i++) {
                    value += amplitude * Noise.noise(x*frequency + time*0.2*frequency, y*frequency, z*frequency);
                    amplitude *= 0.5;
                    frequency *= 2;
                }
                return value;
            }
        };

        // Color palette
        const palettes = [
            [[0.31, 0.27, 0.90], [0.49, 0.23, 0.93], [0.75, 0.15, 0.83], [0.86, 0.15, 0.47], [0.55, 0.36, 0.96]], // Purple/Indigo
            [[0.96, 0.62, 0.04], [0.98, 0.45, 0.09], [0.86, 0.15, 0.15], [0.50, 0.11, 0.11], [0.98, 0.75, 0.14]], // Orange/Red
            [[0.93, 0.28, 0.60], [0.55, 0.36, 0.96], [0.39, 0.40, 0.95], [0.23, 0.51, 0.96], [0.66, 0.33, 0.97]], // Pink/Blue
            [[0.06, 0.73, 0.51], [0.64, 0.90, 0.21], [0.98, 0.80, 0.08], [0.98, 0.57, 0.24], [0.29, 0.87, 0.50]]  // Green/Yellow
        ];

        let currentPalette = 1;

        // Node class
        class Node {
            constructor(pos, level = 0, type = 0) {
                this.pos = new Float32Array(pos);
                this.connections = [];
                this.level = level;
                this.type = type;
                this.size = type === 0 ? 0.7 + Math.random() * 0.5 : 0.4 + Math.random() * 0.5;
                this.distanceFromRoot = 0;
                this.color = new Float32Array(3);
            }

            addConnection(node, strength = 1.0) {
                if (!this.isConnectedTo(node)) {
                    this.connections.push({ node, strength });
                    node.connections.push({ node: this, strength });
                }
            }

            isConnectedTo(node) {
                return this.connections.some(c => c.node === node);
            }
        }

        // Generate neural network
        function generateNetwork(formationIndex, densityFactor = 1.0) {
            const nodes = [];
            let rootNode;

            function generateQuantumCortex() {
                rootNode = new Node([0, 0, 0], 0, 0);
                rootNode.size = 1.5;
                nodes.push(rootNode);

                const layers = 5, primaryAxes = 6, nodesPerAxis = 8, axisLength = 20;
                const axisEndpoints = [];

                for (let a = 0; a < primaryAxes; a++) {
                    const phi = Math.acos(-1 + (2 * a) / primaryAxes);
                    const theta = Math.PI * (1 + Math.sqrt(5)) * a;
                    const dirVec = [
                        Math.sin(phi) * Math.cos(theta),
                        Math.sin(phi) * Math.sin(theta),
                        Math.cos(phi)
                    ];

                    let prevNode = rootNode;
                    for (let i = 1; i <= nodesPerAxis; i++) {
                        const t = i / nodesPerAxis;
                        const distance = axisLength * Math.pow(t, 0.8);
                        const pos = [
                            dirVec[0] * distance,
                            dirVec[1] * distance,
                            dirVec[2] * distance
                        ];
                        const nodeType = (i === nodesPerAxis) ? 1 : 0;
                        const newNode = new Node(pos, i, nodeType);
                        newNode.distanceFromRoot = distance;
                        nodes.push(newNode);
                        prevNode.addConnection(newNode, 1.0 - (t * 0.3));
                        prevNode = newNode;
                        if (i === nodesPerAxis) axisEndpoints.push(newNode);
                    }
                }

                const ringDistances = [5, 10, 15];
                const ringNodes = [];
                for (const ringDist of ringDistances) {
                    const nodesInRing = Math.floor(ringDist * 3 * densityFactor);
                    const ringLayer = [];
                    for (let i = 0; i < nodesInRing; i++) {
                        const t = i / nodesInRing;
                        const ringPhi = Math.acos(2 * Math.random() - 1);
                        const ringTheta = 2 * Math.PI * t;
                        const pos = [
                            ringDist * Math.sin(ringPhi) * Math.cos(ringTheta),
                            ringDist * Math.sin(ringPhi) * Math.sin(ringTheta),
                            ringDist * Math.cos(ringPhi)
                        ];
                        const level = Math.ceil(ringDist / 5);
                        const nodeType = Math.random() < 0.4 ? 1 : 0;
                        const newNode = new Node(pos, level, nodeType);
                        newNode.distanceFromRoot = ringDist;
                        nodes.push(newNode);
                        ringLayer.push(newNode);
                    }
                    ringNodes.push(ringLayer);

                    for (let i = 0; i < ringLayer.length; i++) {
                        const node = ringLayer[i];
                        const nextNode = ringLayer[(i + 1) % ringLayer.length];
                        node.addConnection(nextNode, 0.7);
                    }
                }

                for (const ring of ringNodes) {
                    for (const node of ring) {
                        let closestAxisNode = null;
                        let minDist = Infinity;
                        for (const n of nodes) {
                            if (n === rootNode || n === node) continue;
                            if (n.level === 0 || n.type !== 0) continue;
                            const dist = Vec3.distance(node.pos, n.pos);
                            if (dist < minDist) {
                                minDist = dist;
                                closestAxisNode = n;
                            }
                        }
                        if (closestAxisNode && minDist < 8) {
                            const strength = 0.5 + (1 - minDist / 8) * 0.5;
                            node.addConnection(closestAxisNode, strength);
                        }
                    }
                }
            }

            function generateHyperdimensionalMesh() {
                rootNode = new Node([0, 0, 0], 0, 0);
                rootNode.size = 1.5;
                nodes.push(rootNode);

                const dimensions = 4;
                const nodesPerDimension = Math.floor(40 * densityFactor);
                const maxRadius = 20;

                const dimensionVectors = [
                    [1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]
                ].map(v => {
                    const len = Math.sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]);
                    return [v[0]/len, v[1]/len, v[2]/len];
                });

                const dimensionNodes = [];

                for (let d = 0; d < dimensions; d++) {
                    const dimNodes = [];
                    const dimVec = dimensionVectors[d];
                    for (let i = 0; i < nodesPerDimension; i++) {
                        const distance = maxRadius * Math.pow(Math.random(), 0.7);
                        const randomVec = Vec3.normalize([
                            Math.random() * 2 - 1,
                            Math.random() * 2 - 1,
                            Math.random() * 2 - 1
                        ]);
                        const biasedVec = Vec3.normalize([
                            dimVec[0] * (0.6 + Math.random() * 0.4) + randomVec[0] * 0.3,
                            dimVec[1] * (0.6 + Math.random() * 0.4) + randomVec[1] * 0.3,
                            dimVec[2] * (0.6 + Math.random() * 0.4) + randomVec[2] * 0.3
                        ]);

                        const pos = Vec3.scale(biasedVec, distance);
                        const isLeaf = Math.random() < 0.4 || distance > maxRadius * 0.8;
                        const level = Math.floor(distance / (maxRadius / 4)) + 1;
                        const newNode = new Node(pos, level, isLeaf ? 1 : 0);
                        newNode.distanceFromRoot = distance;
                        newNode.dimension = d;
                        nodes.push(newNode);
                        dimNodes.push(newNode);
                        if (distance < maxRadius * 0.3) rootNode.addConnection(newNode, 0.7);
                    }
                    dimensionNodes.push(dimNodes);
                }

                for (let d = 0; d < dimensions; d++) {
                    const dimNodes = dimensionNodes[d];
                    dimNodes.sort((a, b) => a.distanceFromRoot - b.distanceFromRoot);

                    const layers = 4;
                    const nodesPerLayer = Math.ceil(dimNodes.length / layers);
                    for (let layer = 0; layer < layers; layer++) {
                        const startIdx = layer * nodesPerLayer;
                        const endIdx = Math.min(startIdx + nodesPerLayer, dimNodes.length);
                        for (let i = startIdx; i < endIdx; i++) {
                            const node = dimNodes[i];
                            const connectionsCount = 1 + Math.floor(Math.random() * 3);
                            const nearbyNodes = dimNodes.slice(startIdx, endIdx)
                                .filter(n => n !== node)
                                .sort((a, b) => Vec3.distance(node.pos, a.pos) - Vec3.distance(node.pos, b.pos));
                            for (let j = 0; j < Math.min(connectionsCount, nearbyNodes.length); j++) {
                                if (!node.isConnectedTo(nearbyNodes[j])) {
                                    node.addConnection(nearbyNodes[j], 0.4 + Math.random() * 0.4);
                                }
                            }
                            if (layer > 0) {
                                const prevLayer = dimNodes.slice((layer - 1) * nodesPerLayer, layer * nodesPerLayer)
                                    .sort((a, b) => Vec3.distance(node.pos, a.pos) - Vec3.distance(node.pos, b.pos));
                                if (prevLayer.length > 0 && !node.isConnectedTo(prevLayer[0])) {
                                    node.addConnection(prevLayer[0], 0.8);
                                }
                            }
                        }
                    }
                }
            }

            function generateNeuralVortex() {
                rootNode = new Node([0, 0, 0], 0, 0);
                rootNode.size = 1.8;
                nodes.push(rootNode);

                const numSpirals = 6;
                const totalHeight = 30;
                const maxRadius = 16;
                const nodesPerSpiral = Math.floor(30 * densityFactor);
                const spiralNodes = [];

                for (let s = 0; s < numSpirals; s++) {
                    const spiralPhase = (s / numSpirals) * Math.PI * 2;
                    const spiralArray = [];
                    for (let i = 0; i < nodesPerSpiral; i++) {
                        const t = i / (nodesPerSpiral - 1);
                        const height = (t - 0.5) * totalHeight;
                        const radiusCurve = Math.sin(t * Math.PI);
                        const radius = maxRadius * radiusCurve;
                        const revolutions = 2.5;
                        const angle = spiralPhase + t * Math.PI * 2 * revolutions;

                        const pos = [
                            radius * Math.cos(angle) + (Math.random() - 0.5) * 3,
                            height + (Math.random() - 0.5) * 3,
                            radius * Math.sin(angle) + (Math.random() - 0.5) * 3
                        ];

                        const level = Math.floor(t * 5) + 1;
                        const isLeaf = Math.random() < 0.3 || i > nodesPerSpiral - 3;
                        const newNode = new Node(pos, level, isLeaf ? 1 : 0);
                        newNode.distanceFromRoot = Math.sqrt(radius * radius + height * height);
                        newNode.spiralIndex = s;
                        newNode.spiralPosition = t;
                        nodes.push(newNode);
                        spiralArray.push(newNode);
                    }
                    spiralNodes.push(spiralArray);
                }

                for (const spiral of spiralNodes) {
                    rootNode.addConnection(spiral[0], 1.0);
                    for (let i = 0; i < spiral.length - 1; i++) {
                        spiral[i].addConnection(spiral[i + 1], 0.9);
                    }
                }

                for (let s = 0; s < numSpirals; s++) {
                    const currentSpiral = spiralNodes[s];
                    const nextSpiral = spiralNodes[(s + 1) % numSpirals];
                    const connectionPoints = 5;
                    for (let c = 0; c < connectionPoints; c++) {
                        const t = c / (connectionPoints - 1);
                        const idx1 = Math.floor(t * (currentSpiral.length - 1));
                        const idx2 = Math.floor(t * (nextSpiral.length - 1));
                        currentSpiral[idx1].addConnection(nextSpiral[idx2], 0.7);
                    }
                }
            }

            function generateSynapticCloud() {
                rootNode = new Node([0, 0, 0], 0, 0);
                rootNode.size = 1.5;
                nodes.push(rootNode);

                const numClusters = 6;
                const maxDist = 18;
                const clusterNodes = [];

                for (let c = 0; c < numClusters; c++) {
                    const phi = Math.acos(2 * Math.random() - 1);
                    const theta = 2 * Math.PI * Math.random();
                    const distance = maxDist * (0.3 + 0.7 * Math.random());
                    const pos = [
                        distance * Math.sin(phi) * Math.cos(theta),
                        distance * Math.sin(phi) * Math.sin(theta),
                        distance * Math.cos(phi)
                    ];
                    const clusterNode = new Node(pos, 1, 0);
                    clusterNode.size = 1.2;
                    clusterNode.distanceFromRoot = distance;
                    nodes.push(clusterNode);
                    clusterNodes.push(clusterNode);
                    rootNode.addConnection(clusterNode, 0.9);
                }

                for (let i = 0; i < clusterNodes.length; i++) {
                    for (let j = i + 1; j < clusterNodes.length; j++) {
                        const dist = Vec3.distance(clusterNodes[i].pos, clusterNodes[j].pos);
                        const probability = 1.0 - (dist / (maxDist * 2));
                        if (Math.random() < probability) {
                            const strength = 0.5 + 0.5 * (1 - dist / (maxDist * 2));
                            clusterNodes[i].addConnection(clusterNodes[j], strength);
                        }
                    }
                }

                for (const cluster of clusterNodes) {
                    const clusterSize = Math.floor(20 * densityFactor);
                    const cloudRadius = 7 + Math.random() * 3;
                    for (let i = 0; i < clusterSize; i++) {
                        const radius = cloudRadius * Math.pow(Math.random(), 0.5);
                        const dir = Vec3.normalize([
                            Math.random() * 2 - 1,
                            Math.random() * 2 - 1,
                            Math.random() * 2 - 1
                        ]);
                        const pos = Vec3.add(cluster.pos, Vec3.scale(dir, radius));

                        const distanceFromCluster = radius;
                        const distanceFromRoot = Vec3.distance(rootNode.pos, pos);
                        const level = 2 + Math.floor(distanceFromCluster / 3);
                        const isLeaf = Math.random() < 0.5;
                        const newNode = new Node(pos, level, isLeaf ? 1 : 0);
                        newNode.distanceFromRoot = distanceFromRoot;
                        newNode.clusterRef = cluster;
                        nodes.push(newNode);

                        const strength = 0.7 * (1 - distanceFromCluster / cloudRadius);
                        cluster.addConnection(newNode, strength);

                        const nearbyNodes = nodes.filter(n =>
                            n !== newNode && n !== cluster && n.clusterRef === cluster &&
                            Vec3.distance(n.pos, pos) < cloudRadius * 0.4
                        );
                        const connectionsCount = Math.floor(Math.random() * 3);
                        nearbyNodes.sort((a, b) => Vec3.distance(pos, a.pos) - Vec3.distance(pos, b.pos));
                        for (let j = 0; j < Math.min(connectionsCount, nearbyNodes.length); j++) {
                            const dist = Vec3.distance(pos, nearbyNodes[j].pos);
                            const connStrength = 0.4 * (1 - dist / (cloudRadius * 0.4));
                            newNode.addConnection(nearbyNodes[j], connStrength);
                        }
                    }
                }
            }

            switch (formationIndex % 4) {
                case 0: generateQuantumCortex(); break;
                case 1: generateHyperdimensionalMesh(); break;
                case 2: generateNeuralVortex(); break;
                case 3: generateSynapticCloud(); break;
            }

            if (densityFactor < 1.0) {
                const filteredNodes = [rootNode];
                for (let i = 1; i < nodes.length; i++) {
                    const hash = (i * 31 + Math.floor(densityFactor * 100)) % 100;
                    if (hash < (densityFactor * 100)) filteredNodes.push(nodes[i]);
                }
                filteredNodes.forEach(node => {
                    node.connections = node.connections.filter(c => filteredNodes.includes(c.node));
                });
                return { nodes: filteredNodes, rootNode };
            }

            return { nodes, rootNode };
        }

        // WebGL setup
        const canvas = document.getElementById('glCanvas');
        const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
        if (!gl) return;

        // Shader sources
        const vertexShaderSource = `#version 300 es
        precision highp float;

        uniform mat4 uProjectionMatrix;
        uniform mat4 uModelViewMatrix;
        uniform float uTime;
        uniform float uBaseNodeSize;
        uniform vec3 uPulsePositions[3];
        uniform float uPulseTimes[3];
        uniform float uPulseSpeed;

        in vec3 aPosition;
        in float aNodeSize;
        in float aNodeType;
        in vec3 aColor;
        in float aDistanceFromRoot;

        out vec3 vColor;
        out float vNodeType;
        out vec3 vPosition;
        out float vPulseIntensity;
        out float vDistanceFromRoot;

        float getPulseIntensity(vec3 worldPos, vec3 pulsePos, float pulseTime) {
            if (pulseTime < 0.0) return 0.0;
            float timeSinceClick = uTime - pulseTime;
            if (timeSinceClick < 0.0 || timeSinceClick > 3.0) return 0.0;
            float pulseRadius = timeSinceClick * uPulseSpeed;
            float distToClick = distance(worldPos, pulsePos);
            float pulseThickness = 2.0;
            float waveProximity = abs(distToClick - pulseRadius);
            return smoothstep(pulseThickness, 0.0, waveProximity) * smoothstep(3.0, 0.0, timeSinceClick);
        }

        void main() {
            vNodeType = aNodeType;
            vColor = aColor;
            vDistanceFromRoot = aDistanceFromRoot;

            vec4 worldPos = uModelViewMatrix * vec4(aPosition, 1.0);
            vPosition = worldPos.xyz;

            float totalPulseIntensity = 0.0;
            for (int i = 0; i < 3; i++) {
                totalPulseIntensity += getPulseIntensity(vPosition, uPulsePositions[i], uPulseTimes[i]);
            }
            vPulseIntensity = min(totalPulseIntensity, 1.0);

            float timeScale = 0.5 + 0.5 * sin(uTime * 0.8 + aDistanceFromRoot * 0.2);
            float baseSize = aNodeSize * (0.8 + 0.2 * timeScale);
            float pulseSize = baseSize * (1.0 + vPulseIntensity * 2.0);

            gl_PointSize = pulseSize * uBaseNodeSize * (800.0 / -worldPos.z);
            gl_Position = uProjectionMatrix * worldPos;
        }`;

        const fragmentShaderSource = `#version 300 es
        precision highp float;

        uniform float uTime;

        in vec3 vColor;
        in float vNodeType;
        in vec3 vPosition;
        in float vPulseIntensity;
        in float vDistanceFromRoot;

        out vec4 fragColor;

        void main() {
            vec2 center = 2.0 * gl_PointCoord - 1.0;
            float dist = length(center);
            if (dist > 1.0) discard;

            float glowStrength = 1.0 - smoothstep(0.0, 1.0, dist);
            glowStrength = pow(glowStrength, 1.4);

            vec3 baseColor = vColor * (0.8 + 0.2 * sin(uTime * 0.5 + vDistanceFromRoot * 0.3));
            vec3 finalColor = baseColor;

            if (vPulseIntensity > 0.0) {
                vec3 pulseColor = mix(vec3(1.0), vec3(1.0, 0.5, 0.2), 0.3);
                finalColor = mix(baseColor, pulseColor, vPulseIntensity);
                finalColor *= (1.0 + vPulseIntensity * 0.7);
            }

            float alpha = glowStrength * (0.9 - 0.5 * dist);
            float camDistance = length(vPosition);
            float distanceFade = smoothstep(80.0, 10.0, camDistance);

            if (vNodeType > 0.5) {
                alpha *= 0.85;
            } else {
                finalColor *= 1.2;
            }

            fragColor = vec4(finalColor, alpha * distanceFade);
        }`;

        const lineVertexShaderSource = `#version 300 es
        precision highp float;

        uniform mat4 uProjectionMatrix;
        uniform mat4 uModelViewMatrix;
        uniform float uTime;
        uniform vec3 uPulsePositions[3];
        uniform float uPulseTimes[3];
        uniform float uPulseSpeed;

        in vec3 aPosition;
        in vec3 aStartPoint;
        in vec3 aEndPoint;
        in float aConnectionStrength;
        in vec3 aColor;
        in float aPathIndex;

        out vec3 vColor;
        out float vConnectionStrength;
        out float vPulseIntensity;
        out float vPathPosition;

        float getPulseIntensity(vec3 worldPos, vec3 pulsePos, float pulseTime) {
            if (pulseTime < 0.0) return 0.0;
            float timeSinceClick = uTime - pulseTime;
            if (timeSinceClick < 0.0 || timeSinceClick > 3.0) return 0.0;
            float pulseRadius = timeSinceClick * uPulseSpeed;
            float distToClick = distance(worldPos, pulsePos);
            float pulseThickness = 2.0;
            float waveProximity = abs(distToClick - pulseRadius);
            return smoothstep(pulseThickness, 0.0, waveProximity) * smoothstep(3.0, 0.0, timeSinceClick);
        }

        void main() {
            float t = aPosition.x;
            vPathPosition = t;

            vec3 midPoint = mix(aStartPoint, aEndPoint, 0.5);
            float pathOffset = sin(t * 3.14159) * 0.1;
            vec3 dir = normalize(aEndPoint - aStartPoint);
            vec3 perp = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
            if (length(perp) < 0.1) perp = vec3(1.0, 0.0, 0.0);
            midPoint += perp * pathOffset;

            vec3 p0 = mix(aStartPoint, midPoint, t);
            vec3 p1 = mix(midPoint, aEndPoint, t);
            vec3 finalPos = mix(p0, p1, t);

            vec4 worldPos = uModelViewMatrix * vec4(finalPos, 1.0);

            float totalPulseIntensity = 0.0;
            for (int i = 0; i < 3; i++) {
                totalPulseIntensity += getPulseIntensity(worldPos.xyz, uPulsePositions[i], uPulseTimes[i]);
            }
            vPulseIntensity = min(totalPulseIntensity, 1.0);

            vColor = aColor;
            vConnectionStrength = aConnectionStrength;

            gl_Position = uProjectionMatrix * worldPos;
        }`;

        const lineFragmentShaderSource = `#version 300 es
        precision highp float;

        uniform float uTime;

        in vec3 vColor;
        in float vConnectionStrength;
        in float vPulseIntensity;
        in float vPathPosition;

        out vec4 fragColor;

        void main() {
            vec3 baseColor = vColor * (0.7 + 0.3 * sin(uTime * 0.5 + vPathPosition * 10.0));

            float flowPattern = sin(vPathPosition * 20.0 - uTime * 3.0) * 0.5 + 0.5;
            float flowIntensity = 0.3 * flowPattern * vConnectionStrength;

            vec3 finalColor = baseColor;

            if (vPulseIntensity > 0.0) {
                vec3 pulseColor = mix(vec3(1.0), vec3(1.0, 0.5, 0.2), 0.3);
                finalColor = mix(baseColor, pulseColor, vPulseIntensity);
                flowIntensity += vPulseIntensity * 0.5;
            }

            finalColor *= (0.6 + flowIntensity + vConnectionStrength * 0.4);

            float alpha = 0.8 * vConnectionStrength + 0.2 * flowPattern;
            alpha = mix(alpha, min(1.0, alpha * 2.0), vPulseIntensity);

            fragColor = vec4(finalColor, alpha);
        }`;

        // Compile shader
        function compileShader(source, type) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                console.error('Shader compile error:', gl.getShaderInfoLog(shader));
                gl.deleteShader(shader);
                return null;
            }
            return shader;
        }

        // Create programs
        function createProgram(vsSource, fsSource) {
            const vs = compileShader(vsSource, gl.VERTEX_SHADER);
            const fs = compileShader(fsSource, gl.FRAGMENT_SHADER);
            const program = gl.createProgram();
            gl.attachShader(program, vs);
            gl.attachShader(program, fs);
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
                console.error('Program link error:', gl.getProgramInfoLog(program));
                return null;
            }
            return program;
        }

        const nodeProgram = createProgram(vertexShaderSource, fragmentShaderSource);
        const lineProgram = createProgram(lineVertexShaderSource, lineFragmentShaderSource);

        // Get locations
        const nodeLocations = {
            position: gl.getAttribLocation(nodeProgram, 'aPosition'),
            nodeSize: gl.getAttribLocation(nodeProgram, 'aNodeSize'),
            nodeType: gl.getAttribLocation(nodeProgram, 'aNodeType'),
            color: gl.getAttribLocation(nodeProgram, 'aColor'),
            distanceFromRoot: gl.getAttribLocation(nodeProgram, 'aDistanceFromRoot'),
            projectionMatrix: gl.getUniformLocation(nodeProgram, 'uProjectionMatrix'),
            modelViewMatrix: gl.getUniformLocation(nodeProgram, 'uModelViewMatrix'),
            time: gl.getUniformLocation(nodeProgram, 'uTime'),
            baseNodeSize: gl.getUniformLocation(nodeProgram, 'uBaseNodeSize'),
            pulsePositions: [0, 1, 2].map(i => gl.getUniformLocation(nodeProgram, `uPulsePositions[${i}]`)),
            pulseTimes: [0, 1, 2].map(i => gl.getUniformLocation(nodeProgram, `uPulseTimes[${i}]`)),
            pulseSpeed: gl.getUniformLocation(nodeProgram, 'uPulseSpeed')
        };

        const lineLocations = {
            position: gl.getAttribLocation(lineProgram, 'aPosition'),
            startPoint: gl.getAttribLocation(lineProgram, 'aStartPoint'),
            endPoint: gl.getAttribLocation(lineProgram, 'aEndPoint'),
            connectionStrength: gl.getAttribLocation(lineProgram, 'aConnectionStrength'),
            color: gl.getAttribLocation(lineProgram, 'aColor'),
            pathIndex: gl.getAttribLocation(lineProgram, 'aPathIndex'),
            projectionMatrix: gl.getUniformLocation(lineProgram, 'uProjectionMatrix'),
            modelViewMatrix: gl.getUniformLocation(lineProgram, 'uModelViewMatrix'),
            time: gl.getUniformLocation(lineProgram, 'uTime'),
            pulsePositions: [0, 1, 2].map(i => gl.getUniformLocation(lineProgram, `uPulsePositions[${i}]`)),
            pulseTimes: [0, 1, 2].map(i => gl.getUniformLocation(lineProgram, `uPulseTimes[${i}]`)),
            pulseSpeed: gl.getUniformLocation(lineProgram, 'uPulseSpeed')
        };

        // State
        let network = null;
        let nodeBuffer = null, nodeSizeBuffer = null, nodeTypeBuffer = null, nodeColorBuffer = null, nodeDistBuffer = null;
        let lineBuffer = null, lineStartBuffer = null, lineEndBuffer = null, lineStrengthBuffer = null, lineColorBuffer = null, linePathBuffer = null;
        let nodeCount = 0, lineCount = 0;

        const pulseState = {
            positions: [Vec3.create(1000, 1000, 1000), Vec3.create(1000, 1000, 1000), Vec3.create(1000, 1000, 1000)],
            times: [-1000, -1000, -1000],
            lastIndex: 0
        };

        let camera = {
            position: Vec3.create(0, 5, 22),
            rotation: { x: 0, y: 0 },
            distance: 22,
            autoRotate: true,
            autoRotateSpeed: 0.15
        };

        let mouse = { x: 0, y: 0, down: false, lastX: 0, lastY: 0 };
        let startTime = Date.now();
        let paused = false;

        // Create buffers
        function createNetworkBuffers(formationIndex = 0, density = 1.0) {
            network = generateNetwork(formationIndex, density);

            // Node buffers
            const positions = [], sizes = [], types = [], colors = [], distances = [];
            const palette = palettes[currentPalette];

            network.nodes.forEach((node, i) => {
                positions.push(...node.pos);
                sizes.push(node.size);
                types.push(node.type);
                distances.push(node.distanceFromRoot);

                const colorIdx = Math.min(node.level, palette.length - 1);
                const baseColor = [...palette[colorIdx]];
                baseColor[0] += (Math.random() - 0.5) * 0.1;
                baseColor[1] += (Math.random() - 0.5) * 0.1;
                baseColor[2] += (Math.random() - 0.5) * 0.1;
                colors.push(...baseColor);
            });

            nodeCount = network.nodes.length;

            if (nodeBuffer) gl.deleteBuffer(nodeBuffer);
            nodeBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, nodeBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

            if (nodeSizeBuffer) gl.deleteBuffer(nodeSizeBuffer);
            nodeSizeBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, nodeSizeBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sizes), gl.STATIC_DRAW);

            if (nodeTypeBuffer) gl.deleteBuffer(nodeTypeBuffer);
            nodeTypeBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, nodeTypeBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(types), gl.STATIC_DRAW);

            if (nodeColorBuffer) gl.deleteBuffer(nodeColorBuffer);
            nodeColorBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, nodeColorBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colors), gl.STATIC_DRAW);

            if (nodeDistBuffer) gl.deleteBuffer(nodeDistBuffer);
            nodeDistBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, nodeDistBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(distances), gl.STATIC_DRAW);

            // Line buffers
            const linePositions = [], lineStarts = [], lineEnds = [], lineStrengths = [], lineColors = [], linePaths = [];
            const processed = new Set();
            let pathIdx = 0;

            network.nodes.forEach((node, nodeIdx) => {
                node.connections.forEach(conn => {
                    const otherIdx = network.nodes.indexOf(conn.node);
                    if (otherIdx === -1) return;

                    const key = [Math.min(nodeIdx, otherIdx), Math.max(nodeIdx, otherIdx)].join('-');
                    if (processed.has(key)) return;
                    processed.add(key);

                    const start = node.pos;
                    const end = conn.node.pos;
                    const segments = 15;

                    for (let i = 0; i < segments; i++) {
                        const t = i / (segments - 1);
                        linePositions.push(t, 0, 0);
                        lineStarts.push(...start);
                        lineEnds.push(...end);
                        lineStrengths.push(conn.strength);
                        linePaths.push(pathIdx);

                        const avgLevel = Math.min(Math.floor((node.level + conn.node.level) / 2), palette.length - 1);
                        const baseColor = [...palette[avgLevel]];
                        baseColor[0] += (Math.random() - 0.5) * 0.1;
                        baseColor[1] += (Math.random() - 0.5) * 0.1;
                        baseColor[2] += (Math.random() - 0.5) * 0.1;
                        lineColors.push(...baseColor);
                    }
                    pathIdx++;
                });
            });

            lineCount = linePositions.length / 3;

            if (lineBuffer) gl.deleteBuffer(lineBuffer);
            lineBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(linePositions), gl.STATIC_DRAW);

            if (lineStartBuffer) gl.deleteBuffer(lineStartBuffer);
            lineStartBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, lineStartBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineStarts), gl.STATIC_DRAW);

            if (lineEndBuffer) gl.deleteBuffer(lineEndBuffer);
            lineEndBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, lineEndBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineEnds), gl.STATIC_DRAW);

            if (lineStrengthBuffer) gl.deleteBuffer(lineStrengthBuffer);
            lineStrengthBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, lineStrengthBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineStrengths), gl.STATIC_DRAW);

            if (lineColorBuffer) gl.deleteBuffer(lineColorBuffer);
            lineColorBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, lineColorBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineColors), gl.STATIC_DRAW);

            if (linePathBuffer) gl.deleteBuffer(linePathBuffer);
            linePathBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, linePathBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(linePaths), gl.STATIC_DRAW);
        }

        // Input handling
        canvas.addEventListener('mousedown', e => {
            mouse.down = true;
            mouse.lastX = e.clientX;
            mouse.lastY = e.clientY;
            triggerPulse(e.clientX, e.clientY);
        });

        canvas.addEventListener('mousemove', e => {
            if (mouse.down) {
                const dx = e.clientX - mouse.lastX;
                const dy = e.clientY - mouse.lastY;
                camera.rotation.y += dx * 0.005;
                camera.rotation.x += dy * 0.005;
                camera.rotation.x = Math.max(-Math.PI/2, Math.min(Math.PI/2, camera.rotation.x));
                mouse.lastX = e.clientX;
                mouse.lastY = e.clientY;
                camera.autoRotate = false;
            }
        });

        canvas.addEventListener('mouseup', () => {
            mouse.down = false;
            setTimeout(() => camera.autoRotate = true, 2000);
        });

        canvas.addEventListener('wheel', e => {
            e.preventDefault();
            camera.distance *= 1 + e.deltaY * 0.001;
            camera.distance = Math.max(5, Math.min(100, camera.distance));
        });

        canvas.addEventListener('touchstart', e => {
            if (e.touches.length === 1) {
                mouse.down = true;
                mouse.lastX = e.touches[0].clientX;
                mouse.lastY = e.touches[0].clientY;
                triggerPulse(e.touches[0].clientX, e.touches[0].clientY);
            }
        }, { passive: false });

        canvas.addEventListener('touchmove', e => {
            if (e.touches.length === 1 && mouse.down) {
                const dx = e.touches[0].clientX - mouse.lastX;
                const dy = e.touches[0].clientY - mouse.lastY;
                camera.rotation.y += dx * 0.005;
                camera.rotation.x += dy * 0.005;
                mouse.lastX = e.touches[0].clientX;
                mouse.lastY = e.touches[0].clientY;
                camera.autoRotate = false;
            }
        }, { passive: false });

        canvas.addEventListener('touchend', () => {
            mouse.down = false;
            setTimeout(() => camera.autoRotate = true, 2000);
        });

        function triggerPulse(x, y) {
            const rect = canvas.getBoundingClientRect();
            const ndcX = (x - rect.left) / rect.width * 2 - 1;
            const ndcY = -((y - rect.top) / rect.height) * 2 + 1;

            // Simple unproject to world space at z=0 plane
            const tanFOV = Math.tan(Math.PI / 6);
            const aspect = canvas.width / canvas.height;
            const worldX = ndcX * camera.distance * tanFOV * aspect;
            const worldY = ndcY * camera.distance * tanFOV;

            pulseState.lastIndex = (pulseState.lastIndex + 1) % 3;
            pulseState.positions[pulseState.lastIndex] = Vec3.create(worldX, worldY, 0);
            pulseState.times[pulseState.lastIndex] = (Date.now() - startTime) / 1000;
        }

        // Keyboard controls
        let currentFormation = 0;
        window.addEventListener('keydown', e => {
            if (!frame || e.target !== document.body || e.ctrlKey || e.metaKey || e.altKey) return;
            switch(e.key) {
                case ' ':
                    paused = !paused;
                    break;
                case 'f':
                case 'F':
                    currentFormation = (currentFormation + 1) % 4;
                    createNetworkBuffers(currentFormation);
                    break;
                case '1': case '2': case '3': case '4':
                    currentPalette = parseInt(e.key) - 1;
                    createNetworkBuffers(currentFormation);
                    break;
                case 'r':
                case 'R':
                    camera.rotation = { x: 0, y: 0 };
                    camera.distance = 22;
                    break;
            }
        });

        // Resize
        function resize() {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            gl.viewport(0, 0, canvas.width, canvas.height);
        }
        window.addEventListener('resize', resize);
        resize();

        // Render
        function render() {
            const time = (Date.now() - startTime) / 1000;

            if (camera.autoRotate && !paused) {
                camera.rotation.y += camera.autoRotateSpeed * 0.016;
            }

            // Calculate camera position
            const rotY = camera.rotation.y;
            const rotX = camera.rotation.x;
            camera.position[0] = Math.sin(rotY) * Math.cos(rotX) * camera.distance;
            camera.position[1] = Math.sin(rotX) * camera.distance;
            camera.position[2] = Math.cos(rotY) * Math.cos(rotX) * camera.distance;

            // Matrices
            const projectionMatrix = Mat4.perspective(Math.PI / 3, canvas.width / canvas.height, 0.1, 1200);

            let modelViewMatrix = Mat4.create();
            // LookAt
            const forward = Vec3.normalize(Vec3.subtract(Vec3.create(0,0,0), camera.position));
            const right = Vec3.normalize(Vec3.cross(forward, Vec3.create(0,1,0)));
            const up = Vec3.cross(right, forward);

            modelViewMatrix[0] = right[0]; modelViewMatrix[4] = right[1]; modelViewMatrix[8] = right[2];
            modelViewMatrix[1] = up[0]; modelViewMatrix[5] = up[1]; modelViewMatrix[9] = up[2];
            modelViewMatrix[2] = -forward[0]; modelViewMatrix[6] = -forward[1]; modelViewMatrix[10] = -forward[2];
            modelViewMatrix[12] = -Vec3.dot(right, camera.position);
            modelViewMatrix[13] = -Vec3.dot(up, camera.position);
            modelViewMatrix[14] = Vec3.dot(forward, camera.position);

            // Apply slow rotation to network
            if (!paused) {
                modelViewMatrix = Mat4.rotateY(modelViewMatrix, Math.sin(time * 0.05) * 0.08);
            }

            gl.clearColor(0, 0, 0, 1);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
            gl.disable(gl.DEPTH_TEST);

            // Draw lines
            if (lineCount > 0) {
                gl.useProgram(lineProgram);
                gl.uniformMatrix4fv(lineLocations.projectionMatrix, false, projectionMatrix);
                gl.uniformMatrix4fv(lineLocations.modelViewMatrix, false, modelViewMatrix);
                gl.uniform1f(lineLocations.time, time);
                gl.uniform1f(lineLocations.pulseSpeed, 15.0);

                for (let i = 0; i < 3; i++) {
                    gl.uniform3f(lineLocations.pulsePositions[i], ...pulseState.positions[i]);
                    gl.uniform1f(lineLocations.pulseTimes[i], pulseState.times[i]);
                }

                // Bind line attributes
                gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
                gl.enableVertexAttribArray(lineLocations.position);
                gl.vertexAttribPointer(lineLocations.position, 3, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, lineStartBuffer);
                gl.enableVertexAttribArray(lineLocations.startPoint);
                gl.vertexAttribPointer(lineLocations.startPoint, 3, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, lineEndBuffer);
                gl.enableVertexAttribArray(lineLocations.endPoint);
                gl.vertexAttribPointer(lineLocations.endPoint, 3, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, lineStrengthBuffer);
                gl.enableVertexAttribArray(lineLocations.connectionStrength);
                gl.vertexAttribPointer(lineLocations.connectionStrength, 1, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, lineColorBuffer);
                gl.enableVertexAttribArray(lineLocations.color);
                gl.vertexAttribPointer(lineLocations.color, 3, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, linePathBuffer);
                gl.enableVertexAttribArray(lineLocations.pathIndex);
                gl.vertexAttribPointer(lineLocations.pathIndex, 1, gl.FLOAT, false, 0, 0);

                gl.drawArrays(gl.LINES, 0, lineCount);
            }

            // Draw nodes
            if (nodeCount > 0) {
                gl.useProgram(nodeProgram);
                gl.uniformMatrix4fv(nodeLocations.projectionMatrix, false, projectionMatrix);
                gl.uniformMatrix4fv(nodeLocations.modelViewMatrix, false, modelViewMatrix);
                gl.uniform1f(nodeLocations.time, time);
                gl.uniform1f(nodeLocations.baseNodeSize, 0.5);
                gl.uniform1f(nodeLocations.pulseSpeed, 15.0);

                for (let i = 0; i < 3; i++) {
                    gl.uniform3f(nodeLocations.pulsePositions[i], ...pulseState.positions[i]);
                    gl.uniform1f(nodeLocations.pulseTimes[i], pulseState.times[i]);
                }

                // Bind node attributes
                gl.bindBuffer(gl.ARRAY_BUFFER, nodeBuffer);
                gl.enableVertexAttribArray(nodeLocations.position);
                gl.vertexAttribPointer(nodeLocations.position, 3, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, nodeSizeBuffer);
                gl.enableVertexAttribArray(nodeLocations.nodeSize);
                gl.vertexAttribPointer(nodeLocations.nodeSize, 1, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, nodeTypeBuffer);
                gl.enableVertexAttribArray(nodeLocations.nodeType);
                gl.vertexAttribPointer(nodeLocations.nodeType, 1, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, nodeColorBuffer);
                gl.enableVertexAttribArray(nodeLocations.color);
                gl.vertexAttribPointer(nodeLocations.color, 3, gl.FLOAT, false, 0, 0);

                gl.bindBuffer(gl.ARRAY_BUFFER, nodeDistBuffer);
                gl.enableVertexAttribArray(nodeLocations.distanceFromRoot);
                gl.vertexAttribPointer(nodeLocations.distanceFromRoot, 1, gl.FLOAT, false, 0, 0);

                gl.drawArrays(gl.POINTS, 0, nodeCount);
            }

            frame = requestAnimationFrame(render);
        }

        // Init
        Noise.init();
        createNetworkBuffers(0);
        let frame = 0;
        function syncAnimation() {
            const visible = document.querySelector('#content > .start') &&
                !motion.matches && !document.hidden && window.scrollY < window.innerHeight;
            if (visible && !frame) frame = requestAnimationFrame(render);
            if (!visible && frame) {
                cancelAnimationFrame(frame);
                frame = 0;
            }
        }
        new MutationObserver(syncAnimation).observe(document.getElementById('content'), {childList:true});
        document.addEventListener('visibilitychange', syncAnimation);
        window.addEventListener('scroll', syncAnimation, {passive:true});
        motion.addEventListener('change', syncAnimation);
        syncAnimation();
}());
