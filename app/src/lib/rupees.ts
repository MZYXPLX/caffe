/** "Rs 650", "Rs 1,500". */
export const rupees = (rs: number): string => `Rs ${String(rs).replace(/\B(?=(\d{3})+$)/g, ',')}`;
