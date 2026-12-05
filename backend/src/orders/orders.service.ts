import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { pool } from '../db';

export interface OrderItemInput {
  productId: string;
  quantity: number;
}

export interface CreateOrderDto {
  customerName: string;
  phone?: string;
  zone: string;
  street: string;
  between?: string;
  deliveryNotes?: string;
  couponCode?: string;
  payMethod: string;
  items: OrderItemInput[];
  testMode?: boolean;
}

function orderCode(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PM-${date}-${rand}`;
}

@Injectable()
export class OrdersService {
  async create(dto: CreateOrderDto) {
    if (!dto.customerName?.trim() || !dto.street?.trim() || !dto.zone?.trim()) {
      throw new BadRequestException('Faltan datos de entrega');
    }
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new BadRequestException('El carrito está vacío');
    }

    const ids = dto.items.map((i) => i.productId);
    const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
    const { rows: products } = await pool.query(
      `SELECT id, name, price_ars, maples_equivalent FROM products
       WHERE active = true AND id IN (${placeholders})`,
      ids,
    );
    const byId = new Map(products.map((p) => [p.id, p]));

    let subtotal = 0;
    let totalMaples = 0;
    const lines: Array<{ productId: string; name: string; quantity: number; unitPrice: number; lineTotal: number }> = [];

    for (const item of dto.items) {
      const product = byId.get(item.productId);
      if (!product) continue;
      const quantity = Math.max(1, Math.min(50, Math.trunc(Number(item.quantity) || 1)));
      const unitPrice = Number(product.price_ars);
      const lineTotal = unitPrice * quantity;
      subtotal += lineTotal;
      totalMaples += Number(product.maples_equivalent) * quantity;
      lines.push({
        productId: product.id,
        name: product.name,
        quantity,
        unitPrice,
        lineTotal,
      });
    }

    if (lines.length === 0) {
      throw new BadRequestException('Ningún producto del carrito está disponible');
    }

    let couponCode: string | null = null;
    let couponDiscount = 0;
    const requestedCoupon = dto.couponCode?.trim().toUpperCase();
    if (requestedCoupon) {
      const { rows: coupons } = await pool.query(
        `SELECT * FROM coupons
         WHERE code = $1 AND active = true AND uses < max_uses
           AND (expires_at IS NULL OR expires_at > now())`,
        [requestedCoupon],
      );
      const coupon = coupons[0];
      if (coupon) {
        couponCode = coupon.code;
        couponDiscount = coupon.discount_type === 'percent'
          ? Math.round(subtotal * (Number(coupon.value) / 100))
          : Math.min(Number(coupon.value), subtotal);
      }
    }

    const payMethod = dto.payMethod?.trim() || 'Efectivo al recibir';
    const isCash = /efectivo/i.test(payMethod);
    const discountRate = Number(process.env.CASH_DISCOUNT_RATE || 0.1);
    const afterCoupon = subtotal - couponDiscount;
    const discount = isCash ? Math.round(afterCoupon * discountRate) : 0;

    const threshold = Number(process.env.FREE_SHIPPING_MAPLES_THRESHOLD || 3);
    const minSubtotal = Number(process.env.FREE_SHIPPING_MIN_SUBTOTAL_ARS || 15000);
    const shippingCost = Number(process.env.SHIPPING_COST_ARS || 1500);
    const qualifiesByMaples = totalMaples >= threshold;
    const qualifiesByAmount = subtotal >= minSubtotal;
    const isFreeShipping = qualifiesByMaples || qualifiesByAmount;
    const shipping = isFreeShipping ? 0 : shippingCost;
    const total = afterCoupon - discount + shipping;
    const code = orderCode();

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO orders
          (code, customer_name, phone, zone, street, between_street, pay_method,
           subtotal_ars, discount_ars, coupon_code, coupon_discount_ars,
           shipping_ars, total_ars, total_maples, status, is_test, delivery_notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'confirmado',$15,$16)`,
        [
          code,
          dto.customerName.trim(),
          dto.phone?.trim() || null,
          dto.zone.trim(),
          dto.street.trim(),
          dto.between?.trim() || null,
          payMethod,
          subtotal,
          discount,
          couponCode,
          couponDiscount,
          shipping,
          total,
          Number(totalMaples.toFixed(2)),
          dto.testMode === true,
          dto.deliveryNotes?.trim() || null,
        ],
      );
      for (const line of lines) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price_ars, line_total_ars)
           VALUES ((SELECT id FROM orders WHERE code = $1), $2, $3, $4, $5, $6)`,
          [code, line.productId, line.name, line.quantity, line.unitPrice, line.lineTotal],
        );
      }
      if (couponCode) {
        await client.query(`UPDATE coupons SET uses = uses + 1 WHERE code = $1`, [couponCode]);
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return {
      code,
      isTest: dto.testMode === true,
      customerName: dto.customerName.trim(),
      zone: dto.zone.trim(),
      street: dto.street.trim(),
      deliveryNotes: dto.deliveryNotes?.trim() || null,
      payMethod,
      items: lines,
      subtotalArs: subtotal,
      couponCode,
      couponDiscountArs: couponDiscount,
      discountArs: discount,
      hasCashDiscount: discount > 0,
      shippingArs: shipping,
      totalArs: total,
      totalMaples: Number(totalMaples.toFixed(2)),
      isFreeShipping,
      whatsappText: this.buildWhatsappText({
        code, customerName: dto.customerName.trim(), phone: dto.phone,
        zone: dto.zone.trim(), street: dto.street.trim(), between: dto.between,
        deliveryNotes: dto.deliveryNotes,
        payMethod, lines, subtotal, couponCode, couponDiscount, discount, shipping, total,
      }),
    };
  }

  async findByCode(code: string) {
    const { rows } = await pool.query(`SELECT * FROM orders WHERE code = $1`, [code]);
    if (rows.length === 0) throw new NotFoundException('Pedido no encontrado');
    const order = rows[0];
    const items = await pool.query(
      `SELECT product_name, quantity, unit_price_ars, line_total_ars FROM order_items WHERE order_id = $1`,
      [order.id],
    );
    return {
      code: order.code,
      customerName: order.customer_name,
      zone: order.zone,
      street: order.street,
      deliveryNotes: order.delivery_notes,
      status: order.status,
      subtotalArs: Number(order.subtotal_ars),
      couponCode: order.coupon_code,
      couponDiscountArs: Number(order.coupon_discount_ars),
      discountArs: Number(order.discount_ars),
      shippingArs: Number(order.shipping_ars),
      totalArs: Number(order.total_ars),
      payMethod: order.pay_method,
      paymentStatus: order.payment_status,
      paymentId: order.payment_id,
      preferenceId: order.preference_id,
      paidAt: order.paid_at,
      isTest: order.is_test,
      createdAt: order.created_at,
      items: items.rows,
    };
  }

  async findAll() {
    const { rows } = await pool.query(`
      SELECT code, customer_name, phone, zone, street, between_street, delivery_notes, pay_method,
             subtotal_ars, discount_ars, total_ars, total_maples, status,
             payment_status, payment_id, is_test, created_at
      FROM orders ORDER BY created_at DESC LIMIT 100
    `);

    const codes: string[] = rows.map((r) => r.code);
    const itemsByCode: Record<string, Array<{ name: string; quantity: number }>> = {};
    if (codes.length > 0) {
      const { rows: items } = await pool.query(
        `SELECT o.code, i.product_name, i.quantity
         FROM order_items i
         JOIN orders o ON o.id = i.order_id
         WHERE o.code = ANY($1::text[])
         ORDER BY i.created_at ASC`,
        [codes],
      );
      for (const item of items) {
        if (!itemsByCode[item.code]) itemsByCode[item.code] = [];
        itemsByCode[item.code].push({ name: item.product_name, quantity: item.quantity });
      }
    }

    return rows.map((r) => ({ ...r, items: itemsByCode[r.code] || [] }));
  }

  /** Borra únicamente pedidos marcados como prueba y sus datos asociados. */
  async deleteTestOrders() {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT code FROM orders WHERE is_test = true`,
      );
      const codes: string[] = rows.map((r) => r.code);
      if (codes.length > 0) {
        await client.query(`DELETE FROM reviews WHERE order_code = ANY($1::text[])`, [codes]);
        await client.query(`DELETE FROM coupons WHERE code LIKE 'GRACIAS-%' AND description = 'Descuento por tu reseña' AND code NOT IN (SELECT COALESCE(reward_coupon_code, '') FROM reviews)`);
      }
      const { rowCount } = await client.query(`DELETE FROM orders WHERE is_test = true`);
      await client.query('COMMIT');
      return { deleted: rowCount ?? 0 };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async updateStatus(code: string, status: string) {
    const allowed = ['confirmado', 'preparando', 'en camino', 'entregado', 'cancelado'];
    if (!allowed.includes(status)) throw new BadRequestException('Estado inválido');
    const { rowCount } = await pool.query(
      `UPDATE orders SET status = $1, updated_at = now() WHERE code = $2`,
      [status, code],
    );
    if (rowCount === 0) throw new NotFoundException('Pedido no encontrado');
    return this.findByCode(code);
  }

  private buildWhatsappText(o: {
    code: string; customerName: string; phone?: string; zone: string; street: string;
    between?: string; deliveryNotes?: string; payMethod?: string;
    lines: Array<{ name: string; quantity: number; lineTotal: number }>;
    subtotal: number; couponCode?: string | null; couponDiscount?: number;
    discount: number; shipping: number; total: number;
  }): string {
    const money = (n: number) => `$${n.toLocaleString('es-AR')}`;
    const rate = Math.round(Number(process.env.CASH_DISCOUNT_RATE || 0.1) * 100);

    // Texto plano: sin emojis ni viñetas unicode para que se lea igual en cualquier dispositivo.
    let text = `*¡Hola Punto Maple! Quiero encargar huevos frescos:*\n\n`;
    text += `*Pedido:* ${o.code}\n`;
    text += `*Cliente:* ${o.customerName}\n`;
    text += `*Zona:* ${o.zone}\n`;
    text += `*Dirección:* ${o.street}${o.between ? ` (Entre: ${o.between})` : ''}\n`;
    if (o.deliveryNotes) text += `*Referencias:* ${o.deliveryNotes}\n`;
    if (o.phone) text += `*Teléfono:* ${o.phone}\n`;
    text += `*Forma de Pago:* ${o.payMethod || 'Efectivo al recibir'}\n\n`;

    text += `*DETALLE DEL PEDIDO:*\n`;
    for (const line of o.lines) {
      text += `- ${line.quantity}x ${line.name} (${money(line.lineTotal)})\n`;
    }

    text += `\nSubtotal: ${money(o.subtotal)}\n`;
    if (o.couponDiscount && o.couponDiscount > 0) {
      text += `Cupón ${o.couponCode}: -${money(o.couponDiscount)}\n`;
    }
    if (o.discount > 0) {
      text += `Descuento por pago en efectivo (${rate}%): -${money(o.discount)}\n`;
    }
    text += `Envío: ${o.shipping === 0 ? 'GRATIS' : money(o.shipping)}\n`;
    text += `*TOTAL A PAGAR: ${money(o.total)}*\n\n`;
    text += `_¿Qué día y franja horaria tienen reparto para mi zona?_`;
    return text;
  }
}
