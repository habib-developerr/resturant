import type { OrderDTO, OrderStatus, ReservationDTO, RestaurantSettingsDTO } from '../types.ts';

export function formatMoney(amount: number, symbol = '$'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function sanitizeWhatsAppDigits(raw: string): string {
  return (raw || '').replace(/[^\d]/g, '');
}

export function buildWhatsAppUrl(phoneNumber: string, message: string): string | null {
  const digits = sanitizeWhatsAppDigits(phoneNumber);
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const DEFAULT_ORDER_WHATSAPP_TEMPLATE =
  'Hello! I would like to place an order.\n\nRestaurant: {{restaurant_name}}\nOrder ID: {{order_number}}\n\nCustomer Name: {{customer_name}}\nPhone: {{customer_phone}}\n\nMy Order:\n\n{{items_list}}\n\nTotal Items: {{total_items}}\n{{pricing_summary}}Order Total: {{grand_total}}\n\nOrder Type: {{fulfillment_type}}\n{{address_line}}Payment: {{payment_method}}\n{{notes_line}}\nPlease confirm my order. Thank you!';

const LEGACY_TEMPLATE_PREFIX = 'I would like to place an order:\n*Order ID:* {{order_number}}';

export function formatOrderWhatsAppMessage(
  order: OrderDTO,
  settings: RestaurantSettingsDTO
): string {
  const sym = settings.currencySymbol || '$';
  const totalItems = order.items.reduce((sum, item) => sum + item.quantity, 0);

  const itemsList = order.items
    .map((item, idx) => {
      const variant = item.variantName ? ` (${item.variantName})` : '';
      const unitPrice =
        item.quantity > 0 ? item.lineTotal / item.quantity : item.unitPrice;
      const lines = [`${idx + 1}. ${item.itemName}${variant}`];

      if (item.customizationsJson && item.customizationsJson.length > 0) {
        const customText = item.customizationsJson
          .map(
            (c) =>
              `${c.groupName}: ${c.optionName}${c.price > 0 ? ` (+${formatMoney(c.price, sym)})` : ''}`
          )
          .join(', ');
        lines.push(`   Customizations: ${customText}`);
      }
      if (item.extrasJson && item.extrasJson.length > 0) {
        const extrasText = item.extrasJson
          .map((e) => `${e.name}${e.price > 0 ? ` (+${formatMoney(e.price, sym)})` : ''}`)
          .join(', ');
        lines.push(`   Extras: ${extrasText}`);
      }
      if (item.specialInstructions) {
        lines.push(`   Note: ${item.specialInstructions}`);
      }
      lines.push(`   Quantity: ${item.quantity}`);
      lines.push(`   Unit Price: ${formatMoney(unitPrice, sym)}`);
      lines.push(`   Subtotal: ${formatMoney(item.lineTotal, sym)}`);
      return lines.join('\n');
    })
    .join('\n\n');

  const fulfillmentLabel =
    order.fulfillmentType === 'delivery'
      ? 'Delivery'
      : order.fulfillmentType === 'dine_in'
      ? `Dine-In${order.tableNumber ? ` (Table ${order.tableNumber})` : ''}`
      : 'Pickup';

  const addressLine =
    order.fulfillmentType === 'delivery'
      ? `Delivery Address: ${order.deliveryAddress}${order.deliveryZoneName ? ` (${order.deliveryZoneName})` : ''}\n`
      : order.fulfillmentType === 'dine_in' && order.tableNumber
      ? `Table: ${order.tableNumber}\n`
      : '';

  const pricingLines: string[] = [];
  if (order.discountAmount > 0) {
    pricingLines.push(`Discount: -${formatMoney(order.discountAmount, sym)}`);
  }
  if ((order.loyaltyDiscount ?? 0) > 0) {
    pricingLines.push(
      `Loyalty Redeemed (${order.pointsRedeemed ?? 0} pts): -${formatMoney(order.loyaltyDiscount ?? 0, sym)}`
    );
  }
  if (order.taxAmount > 0) {
    pricingLines.push(`Tax: ${formatMoney(order.taxAmount, sym)}`);
  }
  if (order.deliveryFee > 0) {
    pricingLines.push(`Delivery Fee: ${formatMoney(order.deliveryFee, sym)}`);
  }
  const pricingSummary =
    pricingLines.length > 0 ? `${pricingLines.join('\n')}\n` : '';

  const notesParts: string[] = [];
  if (order.specialInstructions) {
    notesParts.push(`Special Instructions: ${order.specialInstructions}`);
  }
  const notesLine = notesParts.length > 0 ? `\n${notesParts.join('\n')}\n` : '';

  const customTemplate = settings.whatsappOrderTemplate?.trim();
  const isLegacyDefault =
    !customTemplate || customTemplate.includes(LEGACY_TEMPLATE_PREFIX);
  const template = isLegacyDefault
    ? DEFAULT_ORDER_WHATSAPP_TEMPLATE
    : customTemplate;

  const loyaltyLegacyLine =
    !isLegacyDefault && (order.loyaltyDiscount ?? 0) > 0
      ? `Loyalty Points (${order.pointsRedeemed ?? 0} pts): -${formatMoney(order.loyaltyDiscount ?? 0, sym)}\n`
      : '';

  return template
    .replaceAll('{{restaurant_name}}', settings.restaurantName)
    .replaceAll('{{order_number}}', order.orderNumber)
    .replaceAll('{{fulfillment_type}}', fulfillmentLabel)
    .replaceAll('{{customer_name}}', order.customerName)
    .replaceAll('{{customer_phone}}', order.customerPhone)
    .replaceAll('{{address_line}}', addressLine)
    .replaceAll('{{items_list}}', itemsList)
    .replaceAll('{{total_items}}', String(totalItems))
    .replaceAll('{{pricing_summary}}', pricingSummary)
    .replaceAll('{{subtotal}}', formatMoney(order.subtotal, sym))
    .replaceAll('{{discount}}', formatMoney(order.discountAmount, sym))
    .replaceAll('{{tax}}', formatMoney(order.taxAmount, sym))
    .replaceAll('{{delivery_fee}}', formatMoney(order.deliveryFee, sym))
    .replaceAll('{{grand_total}}', formatMoney(order.grandTotal, sym))
    .replaceAll('{{payment_method}}', order.paymentMethod)
    .replaceAll('{{notes_line}}', `${loyaltyLegacyLine}${notesLine}`)
    .trim();
}

export function formatReservationWhatsAppMessage(
  resv: ReservationDTO,
  settings: RestaurantSettingsDTO
): string {
  const requestsLine = resv.specialRequests ? `*Special Requests:* ${resv.specialRequests}\n` : '';
  const template =
    settings.whatsappReservationTemplate ||
    'Hello {{restaurant_name}},\n\nI would like to request a table reservation:\n*Request ID:* {{reservation_code}}\n*Name:* {{customer_name}}\n*Phone:* {{customer_phone}}\n*Date:* {{date}}\n*Time:* {{time}}\n*Guests:* {{guest_count}}\n{{requests_line}}Please confirm availability.';

  return template
    .replaceAll('{{restaurant_name}}', settings.restaurantName)
    .replaceAll('{{reservation_code}}', resv.reservationCode)
    .replaceAll('{{customer_name}}', resv.customerName)
    .replaceAll('{{customer_phone}}', resv.customerPhone)
    .replaceAll('{{date}}', resv.reservationDate)
    .replaceAll('{{time}}', resv.reservationTime)
    .replaceAll('{{guest_count}}', String(resv.guestCount))
    .replaceAll('{{requests_line}}', requestsLine)
    .trim();
}

export function formatStatusLabel(status: OrderStatus | string): string {
  switch (status) {
    case 'new':
      return 'New';
    case 'accepted':
      return 'Accepted';
    case 'preparing':
      return 'Preparing';
    case 'ready_for_pickup':
      return 'Ready for Pickup';
    case 'out_for_delivery':
      return 'Out for Delivery';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'pending':
      return 'Pending';
    case 'rejected':
      return 'Rejected';
    case 'approved':
      return 'Approved';
    case 'hidden':
      return 'Hidden';
    default:
      return status;
  }
}

export function getStatusColorClass(status: string): string {
  switch (status) {
    case 'completed':
    case 'approved':
    case 'accepted':
      return 'text-[#B84F22] bg-[#FBF1EC]';
    case 'preparing':
    case 'ready_for_pickup':
    case 'out_for_delivery':
    case 'pending':
      return 'text-amber-800 bg-amber-50';
    case 'cancelled':
    case 'rejected':
    case 'hidden':
      return 'text-red-800 bg-red-50';
    case 'new':
    default:
      return 'text-sky-800 bg-sky-50';
  }
}

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const content = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) => r.map(csvEscape).join(',')),
  ].join('\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
