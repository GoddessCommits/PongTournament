export interface ArenaRenderFrame {
    width: number;
    height: number;
    leftPaddle: { x: number; y: number; width: number; height: number } | null;
    rightPaddle: { x: number; y: number; width: number; height: number } | null;
    ball: { x: number; y: number; radius: number } | null;
}

const MAX_TRAIL_POINTS = 14;
const TELEPORT_RESET_DIST_SQ = 120 * 120;

function traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

export class NeonArenaRenderer {
    private backdropCanvas: HTMLCanvasElement | null = null;
    private backdropWidth = 0;
    private backdropHeight = 0;
    private trail: { x: number; y: number }[] = [];

    resetTrail() {
        this.trail = [];
    }

    private ensureBackdrop(width: number, height: number): HTMLCanvasElement | null {
        if (typeof document === 'undefined') return null;
        if (this.backdropCanvas && this.backdropWidth === width && this.backdropHeight === height) {
            return this.backdropCanvas;
        }

        const offscreen = document.createElement('canvas');
        offscreen.width = width;
        offscreen.height = height;
        const bctx = offscreen.getContext('2d');
        if (!bctx) return null;

        // Deep cyber gradient backdrop
        const bg = bctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, width * 0.72);
        bg.addColorStop(0, '#0c1538');
        bg.addColorStop(0.6, '#070c22');
        bg.addColorStop(1, '#040714');
        bctx.fillStyle = bg;
        bctx.fillRect(0, 0, width, height);

        // Subtle side ambient glows
        const leftGlow = bctx.createLinearGradient(0, 0, 140, 0);
        leftGlow.addColorStop(0, 'rgba(232, 121, 249, 0.10)');
        leftGlow.addColorStop(1, 'rgba(232, 121, 249, 0)');
        bctx.fillStyle = leftGlow;
        bctx.fillRect(0, 0, 140, height);

        const rightGlow = bctx.createLinearGradient(width - 140, 0, width, 0);
        rightGlow.addColorStop(0, 'rgba(0, 240, 255, 0)');
        rightGlow.addColorStop(1, 'rgba(0, 240, 255, 0.10)');
        bctx.fillStyle = rightGlow;
        bctx.fillRect(width - 140, 0, 140, height);

        // Hexagonal mesh pattern
        const hexRadius = 24;
        const hexHeight = Math.sqrt(3) * hexRadius;
        const colStep = hexRadius * 1.5;

        bctx.strokeStyle = 'rgba(72, 125, 220, 0.08)';
        bctx.lineWidth = 1;
        bctx.beginPath();
        for (let col = -1; col * colStep < width + hexRadius; col++) {
            const cx = col * colStep;
            const yOffset = (col & 1) !== 0 ? hexHeight / 2 : 0;
            for (let row = -1; row * hexHeight < height + hexHeight; row++) {
                const cy = row * hexHeight + yOffset;
                for (let i = 0; i < 6; i++) {
                    const angle = (Math.PI / 3) * i;
                    const px = cx + hexRadius * Math.cos(angle);
                    const py = cy + hexRadius * Math.sin(angle);
                    if (i === 0) bctx.moveTo(px, py);
                    else bctx.lineTo(px, py);
                }
                bctx.closePath();
            }
        }
        bctx.stroke();

        this.backdropCanvas = offscreen;
        this.backdropWidth = width;
        this.backdropHeight = height;
        return offscreen;
    }

    private drawPaddle(
        ctx: CanvasRenderingContext2D,
        paddle: { x: number; y: number; width: number; height: number },
        strokeColor: string,
        fillColor: string,
        glowColor: string
    ) {
        ctx.save();
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 18;
        ctx.fillStyle = fillColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2;
        traceRoundedRect(ctx, paddle.x, paddle.y, paddle.width, paddle.height, 4);
        ctx.fill();
        ctx.stroke();

        // Crisp inner core highlight
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        traceRoundedRect(ctx, paddle.x + 2, paddle.y + 3, Math.max(2, paddle.width - 4), Math.max(4, paddle.height - 6), 2);
        ctx.stroke();
        ctx.restore();
    }

    private drawBallWithTrail(
        ctx: CanvasRenderingContext2D,
        ball: { x: number; y: number; radius: number }
    ) {
        const last = this.trail[this.trail.length - 1];
        if (last) {
            const dx = ball.x - last.x;
            const dy = ball.y - last.y;
            if (dx * dx + dy * dy > TELEPORT_RESET_DIST_SQ) {
                this.trail = [];
            }
        }

        if (!last || Math.abs(ball.x - last.x) > 0.25 || Math.abs(ball.y - last.y) > 0.25) {
            this.trail.push({ x: ball.x, y: ball.y });
            if (this.trail.length > MAX_TRAIL_POINTS) {
                this.trail.shift();
            }
        }

        // Comet trail
        if (this.trail.length > 1) {
            ctx.save();
            ctx.lineCap = 'round';
            for (let i = 1; i < this.trail.length; i++) {
                const p0 = this.trail[i - 1];
                const p1 = this.trail[i];
                const t = i / (this.trail.length - 1);
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.lineWidth = Math.max(1.5, ball.radius * 1.85 * t);
                ctx.strokeStyle = t < 0.45
                    ? `rgba(217, 70, 239, ${(t * 0.55).toFixed(3)})`
                    : `rgba(0, 240, 255, ${(t * 0.72).toFixed(3)})`;
                ctx.shadowColor = t < 0.45 ? '#d946ef' : '#00f0ff';
                ctx.shadowBlur = 10 * t;
                ctx.stroke();
            }
            ctx.restore();
        }

        // Radiant ball core
        ctx.save();
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 20;
        const grad = ctx.createRadialGradient(ball.x, ball.y, 0, ball.x, ball.y, ball.radius * 1.6);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, '#c4fbff');
        grad.addColorStop(1, '#00f0ff');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.closePath();
        ctx.restore();
    }

    render(ctx: CanvasRenderingContext2D, frame: ArenaRenderFrame) {
        const { width, height, leftPaddle, rightPaddle, ball } = frame;

        const backdrop = this.ensureBackdrop(width, height);
        if (backdrop) {
            ctx.drawImage(backdrop, 0, 0);
        } else {
            ctx.fillStyle = '#050816';
            ctx.fillRect(0, 0, width, height);
        }

        // Glowing dotted center line
        ctx.save();
        const netGradient = ctx.createLinearGradient(0, 0, 0, height);
        netGradient.addColorStop(0, 'rgba(0, 240, 255, 0.55)');
        netGradient.addColorStop(0.5, 'rgba(168, 85, 247, 0.7)');
        netGradient.addColorStop(1, 'rgba(232, 121, 249, 0.55)');
        ctx.strokeStyle = netGradient;
        ctx.lineWidth = 2;
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 8;
        ctx.setLineDash([4, 10]);
        ctx.beginPath();
        ctx.moveTo(width / 2, 16);
        ctx.lineTo(width / 2, height - 16);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Neon paddles (left magenta, right cyan)
        if (leftPaddle) {
            this.drawPaddle(ctx, leftPaddle, '#f0abfc', 'rgba(217, 70, 239, 0.22)', '#e879f9');
        }
        if (rightPaddle) {
            this.drawPaddle(ctx, rightPaddle, '#67e8f9', 'rgba(0, 240, 255, 0.22)', '#00f0ff');
        }

        // Ball + comet trail
        if (ball) {
            this.drawBallWithTrail(ctx, ball);
        }
    }
}
