/* ==========================================================================
   wiringData.js — Pinout Registry, Sequential Manual Wiring, Switch Wiring & Physics
   ========================================================================== */

window.FeederWorkbench = window.FeederWorkbench || {};

(function (FW) {
  const WIRE_COLORS = {
    PHASE_R: 0xdc2626,   // Red
    PHASE_Y: 0xeab308,   // Yellow
    PHASE_B: 0x2563eb,   // Blue
    NEUTRAL: 0x06b6d4,   // Cyan
    SIG_VOLT: 0x10b981,  // Green (ZMPT101B & I2C)
    SIG_CURR: 0xf97316,  // Orange (ACS712)
    RELAY: 0x8b5cf6,     // Purple (IN1-IN3)
    ALERT_PINK: 0xec4899,// Pink (Buzzer & Red LED)
    ALERT_WHITE: 0xf1f5f9,// White (Green LED)
    VCC_5V: 0xf43f5e,    // Scarlet (5V DC Rail)
    GND: 0x1e293b        // Black (Common GND)
  };

  // Every interactive pin's hover label & target connection tooltip
  const PIN_METADATA = {
    // Transformers (3x 230V -> 12V Star)
    XFMR_R_12V: { label: "XFMR_R 12V AC", target: "→ L1 Bus (Phase R Supply)" },
    XFMR_R_0V:  { label: "XFMR_R 0V (Neutral)", target: "→ Star Neutral Bus (N)" },
    XFMR_Y_12V: { label: "XFMR_Y 12V AC", target: "→ L2 Bus (Phase Y Supply)" },
    XFMR_Y_0V:  { label: "XFMR_Y 0V (Neutral)", target: "→ Star Neutral Bus (N)" },
    XFMR_B_12V: { label: "XFMR_B 12V AC", target: "→ L3 Bus (Phase B Supply)" },
    XFMR_B_0V:  { label: "XFMR_B 0V (Neutral)", target: "→ Star Neutral Bus (N)" },

    // Star 12V AC Distribution Terminal Block
    BUS_L1_IN:  { label: "AC Bus L1 (Phase R In)", target: "← XFMR_R 12V AC" },
    BUS_L1_ACS: { label: "AC Bus L1 (To ACS712_R)", target: "→ ACS712_R IP+" },
    BUS_L1_V:   { label: "AC Bus L1 (To ZMPT101B_R)", target: "→ ZMPT101B_R Phase" },
    BUS_L2_IN:  { label: "AC Bus L2 (Phase Y In)", target: "← XFMR_Y 12V AC" },
    BUS_L2_ACS: { label: "AC Bus L2 (To ACS712_Y)", target: "→ ACS712_Y IP+" },
    BUS_L2_V:   { label: "AC Bus L2 (To ZMPT101B_Y)", target: "→ ZMPT101B_Y Phase" },
    BUS_L3_IN:  { label: "AC Bus L3 (Phase B In)", target: "← XFMR_B 12V AC" },
    BUS_L3_ACS: { label: "AC Bus L3 (To ACS712_B)", target: "→ ACS712_B IP+" },
    BUS_L3_V:   { label: "AC Bus L3 (To ZMPT101B_B)", target: "→ ZMPT101B_B Phase" },
    BUS_N_1:    { label: "Star Neutral Bus (N)", target: "← XFMR_R/Y/B 0V & Load Neutral" },
    BUS_N_R:    { label: "Neutral N (To ZMPT_R)", target: "→ ZMPT101B_R Neutral" },
    BUS_N_Y:    { label: "Neutral N (To ZMPT_Y)", target: "→ ZMPT101B_Y Neutral" },
    BUS_N_B:    { label: "Neutral N (To ZMPT_B)", target: "→ ZMPT101B_B Neutral" },
    BUS_N_FAULT:{ label: "Star Neutral N (Fault Return)", target: "→ Front Fault PCB Neutral Bus (N)" },

    // Common 5V & GND Distribution Rails
    RAIL_5V_ESP:   { label: "5V DC Rail (ESP32)", target: "→ ESP32 VIN (5V)" },
    RAIL_5V_SENS:  { label: "5V DC Rail (Sensors)", target: "→ ACS712 & ZMPT101B VCC" },
    RAIL_5V_REL:   { label: "5V DC Rail (Relay/LCD)", target: "→ Relay VCC & LCD VCC" },
    RAIL_GND_ESP:  { label: "Common GND (ESP32)", target: "→ ESP32 GND" },
    RAIL_GND_SENS: { label: "Common GND (Sensors)", target: "→ ACS712 & ZMPT101B GND" },
    RAIL_GND_REL:  { label: "Common GND (Relay/LCD)", target: "→ Relay GND & LCD GND" },
    RAIL_GND_ALRT: { label: "Common GND (Alerts)", target: "→ Buzzer (-), Green LED (-), Red LED (-)" },

    // ACS712 Current Sensors (R, Y, B)
    ACS_R_IP_POS: { label: "ACS712_R IP+", target: "← AC Bus L1 (Phase R)" },
    ACS_R_IP_NEG: { label: "ACS712_R IP-", target: "→ Relay CH1 COM" },
    ACS_R_VCC:    { label: "ACS712_R VCC", target: "← 5V DC Rail" },
    ACS_R_OUT:    { label: "ACS712_R OUT", target: "→ ESP32 GPIO 35 (ADC1)" },
    ACS_R_GND:    { label: "ACS712_R GND", target: "← Common GND" },

    ACS_Y_IP_POS: { label: "ACS712_Y IP+", target: "← AC Bus L2 (Phase Y)" },
    ACS_Y_IP_NEG: { label: "ACS712_Y IP-", target: "→ Relay CH2 COM" },
    ACS_Y_VCC:    { label: "ACS712_Y VCC", target: "← 5V DC Rail" },
    ACS_Y_OUT:    { label: "ACS712_Y OUT", target: "→ ESP32 GPIO 32 (ADC1)" },
    ACS_Y_GND:    { label: "ACS712_Y GND", target: "← Common GND" },

    ACS_B_IP_POS: { label: "ACS712_B IP+", target: "← AC Bus L3 (Phase B)" },
    ACS_B_IP_NEG: { label: "ACS712_B IP-", target: "→ Relay CH3 COM" },
    ACS_B_VCC:    { label: "ACS712_B VCC", target: "← 5V DC Rail" },
    ACS_B_OUT:    { label: "ACS712_B OUT", target: "→ ESP32 GPIO 33 (ADC1)" },
    ACS_B_GND:    { label: "ACS712_B GND", target: "← Common GND" },

    // ZMPT101B Voltage Sensors (R, Y, B)
    ZMPT_R_PH:  { label: "ZMPT101B_R Phase", target: "← AC Bus L1 (Phase R)" },
    ZMPT_R_N:   { label: "ZMPT101B_R Neutral", target: "← Star Neutral Bus (N)" },
    ZMPT_R_VCC: { label: "ZMPT101B_R VCC", target: "← 5V DC Rail" },
    ZMPT_R_OUT: { label: "ZMPT101B_R OUT", target: "→ ESP32 GPIO 36 (VP)" },
    ZMPT_R_GND: { label: "ZMPT101B_R GND", target: "← Common GND" },

    ZMPT_Y_PH:  { label: "ZMPT101B_Y Phase", target: "← AC Bus L2 (Phase Y)" },
    ZMPT_Y_N:   { label: "ZMPT101B_Y Neutral", target: "← Star Neutral Bus (N)" },
    ZMPT_Y_VCC: { label: "ZMPT101B_Y VCC", target: "← 5V DC Rail" },
    ZMPT_Y_OUT: { label: "ZMPT101B_Y OUT", target: "→ ESP32 GPIO 39 (VN)" },
    ZMPT_Y_GND: { label: "ZMPT101B_Y GND", target: "← Common GND" },

    ZMPT_B_PH:  { label: "ZMPT101B_B Phase", target: "← AC Bus L3 (Phase B)" },
    ZMPT_B_N:   { label: "ZMPT101B_B Neutral", target: "← Star Neutral Bus (N)" },
    ZMPT_B_VCC: { label: "ZMPT101B_B VCC", target: "← 5V DC Rail" },
    ZMPT_B_OUT: { label: "ZMPT101B_B OUT", target: "→ ESP32 GPIO 34 (ADC1)" },
    ZMPT_B_GND: { label: "ZMPT101B_B GND", target: "← Common GND" },

    // DOIT ESP32 DevKit V1 (All 30 Header Pins)
    ESP32_EN:    { label: "ESP32 EN (Reset)", target: "Active-low Chip Enable (NC)" },
    ESP32_VP:    { label: "ESP32 GPIO 36 (VP)", target: "← ZMPT101B_R OUT (Phase R Voltage)" },
    ESP32_VN:    { label: "ESP32 GPIO 39 (VN)", target: "← ZMPT101B_Y OUT (Phase Y Voltage)" },
    ESP32_D34:   { label: "ESP32 GPIO 34", target: "← ZMPT101B_B OUT (Phase B Voltage)" },
    ESP32_D35:   { label: "ESP32 GPIO 35", target: "← ACS712_R OUT (Phase R Current)" },
    ESP32_D32:   { label: "ESP32 GPIO 32", target: "← ACS712_Y OUT (Phase Y Current)" },
    ESP32_D33:   { label: "ESP32 GPIO 33", target: "← ACS712_B OUT (Phase B Current)" },
    ESP32_D25:   { label: "ESP32 GPIO 25", target: "→ Relay CH1 IN1 (Phase R Breaker)" },
    ESP32_D26:   { label: "ESP32 GPIO 26", target: "→ Relay CH2 IN2 (Phase Y Breaker)" },
    ESP32_D27:   { label: "ESP32 GPIO 27", target: "→ Relay CH3 IN3 (Phase B Breaker)" },
    ESP32_D14:   { label: "ESP32 GPIO 14", target: "→ Piezo Buzzer (+)" },
    ESP32_D12:   { label: "ESP32 GPIO 12", target: "→ Green Healthy LED (+)" },
    ESP32_D13:   { label: "ESP32 GPIO 13", target: "→ Red Fault LED (+)" },
    ESP32_GND_L: { label: "ESP32 GND (Left)", target: "← Common GND Rail" },
    ESP32_VIN:   { label: "ESP32 VIN (5V)", target: "← 5V DC Supply Rail" },

    ESP32_D23:   { label: "ESP32 GPIO 23", target: "Available (VSPI MOSI)" },
    ESP32_D22:   { label: "ESP32 GPIO 22 (SCL)", target: "→ 16×2 I2C LCD SCL" },
    ESP32_TX0:   { label: "ESP32 GPIO 1 (TX0)", target: "USB Serial Monitor TX" },
    ESP32_RX0:   { label: "ESP32 GPIO 3 (RX0)", target: "USB Serial Monitor RX" },
    ESP32_D21:   { label: "ESP32 GPIO 21 (SDA)", target: "→ 16×2 I2C LCD SDA" },
    ESP32_D19:   { label: "ESP32 GPIO 19", target: "Available (VSPI MISO)" },
    ESP32_D18:   { label: "ESP32 GPIO 18", target: "Available (VSPI SCK)" },
    ESP32_D5:    { label: "ESP32 GPIO 5", target: "Available (VSPI CS)" },
    ESP32_TX2:   { label: "ESP32 GPIO 17 (TX2)", target: "Available (UART2 TX)" },
    ESP32_RX2:   { label: "ESP32 GPIO 16 (RX2)", target: "Available (UART2 RX)" },
    ESP32_D4:    { label: "ESP32 GPIO 4", target: "Available (ADC2/Touch)" },
    ESP32_D2:    { label: "ESP32 GPIO 2 (LED)", target: "Onboard Blue Status LED" },
    ESP32_D15:   { label: "ESP32 GPIO 15", target: "Available (ADC2/Touch)" },
    ESP32_GND_R: { label: "ESP32 GND (Right)", target: "Common Ground Reference" },
    ESP32_3V3:   { label: "ESP32 3.3V Out", target: "Internal 3.3V Regulator Output" },

    // 4-Channel 5V Relay Module
    RELAY_CH1_NO:  { label: "Relay CH1 NO", target: "Normally Open (Unused)" },
    RELAY_CH1_COM: { label: "Relay CH1 COM", target: "← ACS712_R IP- (Phase R)" },
    RELAY_CH1_NC:  { label: "Relay CH1 NC", target: "→ Tower Feeder R (Sending End)" },
    RELAY_CH2_NO:  { label: "Relay CH2 NO", target: "Normally Open (Unused)" },
    RELAY_CH2_COM: { label: "Relay CH2 COM", target: "← ACS712_Y IP- (Phase Y)" },
    RELAY_CH2_NC:  { label: "Relay CH2 NC", target: "→ Tower Feeder Y (Sending End)" },
    RELAY_CH3_NO:  { label: "Relay CH3 NO", target: "Normally Open (Unused)" },
    RELAY_CH3_COM: { label: "Relay CH3 COM", target: "← ACS712_B IP- (Phase B)" },
    RELAY_CH3_NC:  { label: "Relay CH3 NC", target: "→ Tower Feeder B (Sending End)" },
    RELAY_CH4_NO:  { label: "Relay CH4 NO", target: "Spare Breaker Channel" },
    RELAY_CH4_COM: { label: "Relay CH4 COM", target: "Spare Breaker Channel" },
    RELAY_CH4_NC:  { label: "Relay CH4 NC", target: "Spare Breaker Channel" },
    RELAY_GND:     { label: "Relay GND", target: "← Common GND Rail" },
    RELAY_IN1:     { label: "Relay IN1 (CH1)", target: "← ESP32 GPIO 25" },
    RELAY_IN2:     { label: "Relay IN2 (CH2)", target: "← ESP32 GPIO 26" },
    RELAY_IN3:     { label: "Relay IN3 (CH3)", target: "← ESP32 GPIO 27" },
    RELAY_IN4:     { label: "Relay IN4 (CH4)", target: "Spare Control Input" },
    RELAY_VCC:     { label: "Relay VCC (5V)", target: "← 5V DC Supply Rail" },

    // 16x2 I2C LCD
    LCD_GND: { label: "16×2 LCD GND", target: "← Common GND Rail" },
    LCD_VCC: { label: "16×2 LCD VCC", target: "← 5V DC Supply Rail" },
    LCD_SDA: { label: "16×2 LCD SDA", target: "← ESP32 GPIO 21" },
    LCD_SCL: { label: "16×2 LCD SCL", target: "← ESP32 GPIO 22" },

    // Piezo Buzzer & Status LEDs
    BUZZER_POS:    { label: "5V Piezo Buzzer (+)", target: "← ESP32 GPIO 14" },
    BUZZER_NEG:    { label: "5V Piezo Buzzer (-)", target: "← Common GND Rail" },
    LED_GREEN_POS: { label: "Green Healthy LED (+ via 220 Ω)", target: "← ESP32 GPIO 12" },
    LED_GREEN_NEG: { label: "Green Healthy LED (-)", target: "← Common GND Rail" },
    LED_RED_POS:   { label: "Red Fault LED (+ via 220 Ω)", target: "← ESP32 GPIO 13" },
    LED_RED_NEG:   { label: "Red Fault LED (-)", target: "← Common GND Rail" },

    // Overhead Line Sending, Tower Taps (2/4/6 km) & Receiving Ends
    TOWER_FEED_R: { label: "Tower Sending Feeder R", target: "← Relay CH1 NC" },
    TOWER_FEED_Y: { label: "Tower Sending Feeder Y", target: "← Relay CH2 NC" },
    TOWER_FEED_B: { label: "Tower Sending Feeder B", target: "← Relay CH3 NC" },
    TOWER_END_R:  { label: "Tower 6km Line End R", target: "→ Load Bulb R (+)" },
    TOWER_END_Y:  { label: "Tower 6km Line End Y", target: "→ Load Bulb Y (+)" },
    TOWER_END_B:  { label: "Tower 6km Line End B", target: "→ Load Bulb B (+)" },

    TOWER_2KM_TAP_R: { label: "2 km Tower Tap (Phase R)", target: "→ Fault Panel A 2 km R Bus & 10 Ω Limiter" },
    TOWER_2KM_TAP_Y: { label: "2 km Tower Tap (Phase Y)", target: "→ Fault Panel A 2 km Y Bus" },
    TOWER_2KM_TAP_B: { label: "2 km Tower Tap (Phase B)", target: "→ Fault Panel A 2 km B Bus" },

    TOWER_4KM_TAP_R: { label: "4 km Tower Tap (Phase R)", target: "→ Fault Panel A 4 km R Bus & 10 Ω Limiter" },
    TOWER_4KM_TAP_Y: { label: "4 km Tower Tap (Phase Y)", target: "→ Fault Panel A 4 km Y Bus" },
    TOWER_4KM_TAP_B: { label: "4 km Tower Tap (Phase B)", target: "→ Fault Panel A 4 km B Bus" },

    TOWER_6KM_TAP_R: { label: "6 km Tower Tap (Phase R)", target: "→ Fault Panel A 6 km R Bus & 10 Ω Limiter" },
    TOWER_6KM_TAP_Y: { label: "6 km Tower Tap (Phase Y)", target: "→ Fault Panel A 6 km Y Bus" },
    TOWER_6KM_TAP_B: { label: "6 km Tower Tap (Phase B)", target: "→ Fault Panel A 6 km B Bus" },

    // Front Fault Panel A & B Terminals (10 Ω limiters + Switch Terminals)
    FAULT_A_N_BUS:    { label: "Fault PCB Neutral Bus (N)", target: "← Star Neutral Bus (N) → L-G / L-L-G Switches" },
    FAULT_2KM_R_IN:   { label: "2 km R Tap In → 10 Ω Limiter", target: "← 2 km Tower Tap R → 2 km L-G/L-L/3-Ph SW" },
    FAULT_2KM_Y_IN:   { label: "2 km Y Tap In → L-L / L-L-G / 3-Ph SW", target: "← 2 km Tower Tap Y" },
    FAULT_2KM_B_IN:   { label: "2 km B Tap In → 3-Phase SW", target: "← 2 km Tower Tap B" },
    FAULT_2KM_R_LIM:  { label: "2 km 10 Ω Limiter Out → SW Common", target: "Feeds 2 km L-G, L-L, L-L-G, 3-Ph Switches" },
    FAULT_2KM_SW_LG:  { label: "2 km L-G Switch Terminal", target: "Shorts Phase R (via 10 Ω) to Neutral N" },
    FAULT_2KM_SW_LL:  { label: "2 km L-L Switch Terminal", target: "Shorts Phase R (via 10 Ω) to Phase Y" },
    FAULT_2KM_SW_LLG: { label: "2 km L-L-G Switch Terminal", target: "Shorts R + Y (via 10 Ω) to Neutral N" },
    FAULT_2KM_SW_LLL: { label: "2 km 3-Phase Switch Terminal", target: "Shorts R + Y + B through 10 Ω Limiters" },

    FAULT_4KM_R_IN:   { label: "4 km R Tap In → 10 Ω Limiter", target: "← 4 km Tower Tap R → 4 km L-G/L-L/3-Ph SW" },
    FAULT_4KM_Y_IN:   { label: "4 km Y Tap In → L-L / L-L-G / 3-Ph SW", target: "← 4 km Tower Tap Y" },
    FAULT_4KM_B_IN:   { label: "4 km B Tap In → 3-Phase SW", target: "← 4 km Tower Tap B" },
    FAULT_4KM_R_LIM:  { label: "4 km 10 Ω Limiter Out → SW Common", target: "Feeds 4 km L-G, L-L, L-L-G, 3-Ph Switches" },
    FAULT_4KM_SW_LG:  { label: "4 km L-G Switch Terminal", target: "Shorts Phase R (via 10 Ω) to Neutral N" },
    FAULT_4KM_SW_LL:  { label: "4 km L-L Switch Terminal", target: "Shorts Phase R (via 10 Ω) to Phase Y" },
    FAULT_4KM_SW_LLG: { label: "4 km L-L-G Switch Terminal", target: "Shorts R + Y (via 10 Ω) to Neutral N" },
    FAULT_4KM_SW_LLL: { label: "4 km 3-Phase Switch Terminal", target: "Shorts R + Y + B through 10 Ω Limiters" },

    FAULT_6KM_R_IN:   { label: "6 km R Tap In → 10 Ω Limiter", target: "← 6 km Tower Tap R → 6 km L-G/L-L/3-Ph SW" },
    FAULT_6KM_Y_IN:   { label: "6 km Y Tap In → L-L / L-L-G / 3-Ph SW", target: "← 6 km Tower Tap Y" },
    FAULT_6KM_B_IN:   { label: "6 km B Tap In → 3-Phase SW", target: "← 6 km Tower Tap B" },
    FAULT_6KM_R_LIM:  { label: "6 km 10 Ω Limiter Out → SW Common", target: "Feeds 6 km L-G, L-L, L-L-G, 3-Ph Switches" },
    FAULT_6KM_SW_LG:  { label: "6 km L-G Switch Terminal", target: "Shorts Phase R (via 10 Ω) to Neutral N" },
    FAULT_6KM_SW_LL:  { label: "6 km L-L Switch Terminal", target: "Shorts Phase R (via 10 Ω) to Phase Y" },
    FAULT_6KM_SW_LLG: { label: "6 km L-L-G Switch Terminal", target: "Shorts R + Y (via 10 Ω) to Neutral N" },
    FAULT_6KM_SW_LLL: { label: "6 km 3-Phase Switch Terminal", target: "Shorts R + Y + B through 10 Ω Limiters" },

    FAULT_B_OPEN_2KM: { label: "Open-Conductor SW (2 km Series Loop)", target: "Series break-wire on Phase R @ 2 km span" },
    FAULT_B_OPEN_4KM: { label: "Open-Conductor SW (4 km Series Loop)", target: "Series break-wire on Phase R @ 4 km span" },
    FAULT_B_OPEN_6KM: { label: "Open-Conductor SW (6 km Series Loop)", target: "Series break-wire on Phase R @ 6 km span" },
    FAULT_B_N_TIE:    { label: "Fault Panel B Reference Neutral", target: "← Fault Panel A Neutral Bus (N)" },

    // Right Load Bank (3x 12V Bulbs in Star)
    BULB_R_POS: { label: "12V Bulb R (+)", target: "← Tower 6km Line End R" },
    BULB_R_NEG: { label: "12V Bulb R (-)", target: "→ Star Neutral Bus (N)" },
    BULB_Y_POS: { label: "12V Bulb Y (+)", target: "← Tower 6km Line End Y" },
    BULB_Y_NEG: { label: "12V Bulb Y (-)", target: "→ Star Neutral Bus (N)" },
    BULB_B_POS: { label: "12V Bulb B (+)", target: "← Tower 6km Line End B" },
    BULB_B_NEG: { label: "12V Bulb B (-)", target: "→ Star Neutral Bus (N)" },
    LOAD_N_BUS: { label: "Load Bank Star Neutral", target: "→ Main Star Neutral Bus (N)" }
  };

  // Core System Wiring ordered sequentially:
  // Transformers -> ACS712 -> ZMPT101B -> 4-Ch Relay -> ESP32 -> Towers/Bulbs -> LCD/Buzzer/LEDs
  const WIRING_CONNECTIONS = [
    // 1. TRANSFORMERS (Left Side First)
    { id: "w_xfmr_r",  title: "Transformer R (12V) → AC Bus L1", from: "XFMR_R_12V", to: "BUS_L1_IN", color: WIRE_COLORS.PHASE_R, arc: 0.32, manual: true },
    { id: "w_xfmr_y",  title: "Transformer Y (12V) → AC Bus L2", from: "XFMR_Y_12V", to: "BUS_L2_IN", color: WIRE_COLORS.PHASE_Y, arc: 0.34, manual: true },
    { id: "w_xfmr_b",  title: "Transformer B (12V) → AC Bus L3", from: "XFMR_B_12V", to: "BUS_L3_IN", color: WIRE_COLORS.PHASE_B, arc: 0.36, manual: true },
    { id: "w_xfmr_rn", title: "Transformer R/Y/B (0V) → Star Neutral N", from: "XFMR_R_0V", to: "BUS_N_1", color: WIRE_COLORS.NEUTRAL, arc: 0.25, manual: true },
    { id: "w_xfmr_yn", title: "Transformer Y (0V) → Star Neutral N", from: "XFMR_Y_0V", to: "BUS_N_1", color: WIRE_COLORS.NEUTRAL, arc: 0.29, manual: false, bundleWith: "w_xfmr_rn" },
    { id: "w_xfmr_bn", title: "Transformer B (0V) → Star Neutral N", from: "XFMR_B_0V", to: "BUS_N_1", color: WIRE_COLORS.NEUTRAL, arc: 0.33, manual: false, bundleWith: "w_xfmr_rn" },

    // 2. ACS712 CURRENT SENSORS (Series Input + Signal Output to ESP32)
    { id: "w_acs_r_in",  title: "AC Bus L1 → ACS712_R IP+ (Series)", from: "BUS_L1_ACS", to: "ACS_R_IP_POS", color: WIRE_COLORS.PHASE_R, arc: 0.30, manual: true },
    { id: "w_acs_y_in",  title: "AC Bus L2 → ACS712_Y IP+ (Series)", from: "BUS_L2_ACS", to: "ACS_Y_IP_POS", color: WIRE_COLORS.PHASE_Y, arc: 0.32, manual: true },
    { id: "w_acs_b_in",  title: "AC Bus L3 → ACS712_B IP+ (Series)", from: "BUS_L3_ACS", to: "ACS_B_IP_POS", color: WIRE_COLORS.PHASE_B, arc: 0.34, manual: true },
    { id: "w_acs_r_out", title: "ACS712_R OUT → ESP32 GPIO 35", from: "ACS_R_OUT", to: "ESP32_D35", color: WIRE_COLORS.SIG_CURR, arc: 0.62, manual: true },
    { id: "w_acs_y_out", title: "ACS712_Y OUT → ESP32 GPIO 32", from: "ACS_Y_OUT", to: "ESP32_D32", color: WIRE_COLORS.SIG_CURR, arc: 0.65, manual: true },
    { id: "w_acs_b_out", title: "ACS712_B OUT → ESP32 GPIO 33", from: "ACS_B_OUT", to: "ESP32_D33", color: WIRE_COLORS.SIG_CURR, arc: 0.68, manual: true },

    // 3. ZMPT101B VOLTAGE SENSORS (Parallel Phase/N + Signal Output to ESP32)
    { id: "w_zmpt_r_ph",  title: "AC Bus L1 → ZMPT101B_R Phase (& Neutral N)", from: "BUS_L1_V", to: "ZMPT_R_PH", color: WIRE_COLORS.PHASE_R, arc: 0.28, manual: true },
    { id: "w_zmpt_y_ph",  title: "AC Bus L2 → ZMPT101B_Y Phase (& Neutral N)", from: "BUS_L2_V", to: "ZMPT_Y_PH", color: WIRE_COLORS.PHASE_Y, arc: 0.30, manual: true },
    { id: "w_zmpt_b_ph",  title: "AC Bus L3 → ZMPT101B_B Phase (& Neutral N)", from: "BUS_L3_V", to: "ZMPT_B_PH", color: WIRE_COLORS.PHASE_B, arc: 0.32, manual: true },
    { id: "w_zmpt_r_n",   title: "Star Neutral N → ZMPT101B_R Neutral", from: "BUS_N_R", to: "ZMPT_R_N", color: WIRE_COLORS.NEUTRAL, arc: 0.24, manual: false, bundleWith: "w_zmpt_r_ph" },
    { id: "w_zmpt_y_n",   title: "Star Neutral N → ZMPT101B_Y Neutral", from: "BUS_N_Y", to: "ZMPT_Y_N", color: WIRE_COLORS.NEUTRAL, arc: 0.26, manual: false, bundleWith: "w_zmpt_y_ph" },
    { id: "w_zmpt_b_n",   title: "Star Neutral N → ZMPT101B_B Neutral", from: "BUS_N_B", to: "ZMPT_B_N", color: WIRE_COLORS.NEUTRAL, arc: 0.28, manual: false, bundleWith: "w_zmpt_b_ph" },
    { id: "w_zmpt_r_out", title: "ZMPT101B_R OUT → ESP32 GPIO 36 (VP)", from: "ZMPT_R_OUT", to: "ESP32_VP", color: WIRE_COLORS.SIG_VOLT, arc: 0.58, manual: true },
    { id: "w_zmpt_y_out", title: "ZMPT101B_Y OUT → ESP32 GPIO 39 (VN)", from: "ZMPT_Y_OUT", to: "ESP32_VN", color: WIRE_COLORS.SIG_VOLT, arc: 0.62, manual: true },
    { id: "w_zmpt_b_out", title: "ZMPT101B_B OUT → ESP32 GPIO 34", from: "ZMPT_B_OUT", to: "ESP32_D34", color: WIRE_COLORS.SIG_VOLT, arc: 0.66, manual: true },

    // 4. 4-CHANNEL RELAY BREAKER (Series COM/NC + ESP32 Control IN1-IN3)
    { id: "w_rel_r_com", title: "ACS712_R IP- → Relay CH1 COM", from: "ACS_R_IP_NEG", to: "RELAY_CH1_COM", color: WIRE_COLORS.PHASE_R, arc: 0.78, manual: true },
    { id: "w_rel_y_com", title: "ACS712_Y IP- → Relay CH2 COM", from: "ACS_Y_IP_NEG", to: "RELAY_CH2_COM", color: WIRE_COLORS.PHASE_Y, arc: 0.82, manual: true },
    { id: "w_rel_b_com", title: "ACS712_B IP- → Relay CH3 COM", from: "ACS_B_IP_NEG", to: "RELAY_CH3_COM", color: WIRE_COLORS.PHASE_B, arc: 0.86, manual: true },
    { id: "w_rel_r_nc",  title: "Relay CH1 NC → Tower Feeder R", from: "RELAY_CH1_NC", to: "TOWER_FEED_R", color: WIRE_COLORS.PHASE_R, arc: 0.72, manual: true },
    { id: "w_rel_y_nc",  title: "Relay CH2 NC → Tower Feeder Y", from: "RELAY_CH2_NC", to: "TOWER_FEED_Y", color: WIRE_COLORS.PHASE_Y, arc: 0.76, manual: true },
    { id: "w_rel_b_nc",  title: "Relay CH3 NC → Tower Feeder B", from: "RELAY_CH3_NC", to: "TOWER_FEED_B", color: WIRE_COLORS.PHASE_B, arc: 0.80, manual: true },
    { id: "w_rel_in1",   title: "ESP32 GPIO 25 → Relay IN1", from: "ESP32_D25", to: "RELAY_IN1", color: WIRE_COLORS.RELAY, arc: 0.44, manual: true },
    { id: "w_rel_in2",   title: "ESP32 GPIO 26 → Relay IN2", from: "ESP32_D26", to: "RELAY_IN2", color: WIRE_COLORS.RELAY, arc: 0.47, manual: true },
    { id: "w_rel_in3",   title: "ESP32 GPIO 27 → Relay IN3", from: "ESP32_D27", to: "RELAY_IN3", color: WIRE_COLORS.RELAY, arc: 0.50, manual: true },

    // 5. ESP32 & MODULE 5V / GND POWER RAILS
    { id: "w_esp_5v",  title: "5V DC Rail → ESP32 VIN (& Module 5V)", from: "RAIL_5V_ESP", to: "ESP32_VIN", color: WIRE_COLORS.VCC_5V, arc: 0.54, manual: true },
    { id: "w_esp_gnd", title: "Common GND → ESP32 GND (& Module GND)", from: "RAIL_GND_ESP", to: "ESP32_GND_L", color: WIRE_COLORS.GND, arc: 0.50, manual: true },

    // 6. TOWERS & LOAD BANK BULBS
    { id: "w_load_r",    title: "Tower 6km Line R → 12V Bulb R (+)", from: "TOWER_END_R", to: "BULB_R_POS", color: WIRE_COLORS.PHASE_R, arc: 0.48, manual: true },
    { id: "w_load_y",    title: "Tower 6km Line Y → 12V Bulb Y (+)", from: "TOWER_END_Y", to: "BULB_Y_POS", color: WIRE_COLORS.PHASE_Y, arc: 0.50, manual: true },
    { id: "w_load_b",    title: "Tower 6km Line B → 12V Bulb B (+)", from: "TOWER_END_B", to: "BULB_B_POS", color: WIRE_COLORS.PHASE_B, arc: 0.52, manual: true },
    { id: "w_load_rn",   title: "12V Bulb R (-) → Load Neutral", from: "BULB_R_NEG", to: "LOAD_N_BUS", color: WIRE_COLORS.NEUTRAL, arc: 0.16, manual: false, bundleWith: "w_load_r" },
    { id: "w_load_yn",   title: "12V Bulb Y (-) → Load Neutral", from: "BULB_Y_NEG", to: "LOAD_N_BUS", color: WIRE_COLORS.NEUTRAL, arc: 0.16, manual: false, bundleWith: "w_load_y" },
    { id: "w_load_bn",   title: "12V Bulb B (-) → Load Neutral", from: "BULB_B_NEG", to: "LOAD_N_BUS", color: WIRE_COLORS.NEUTRAL, arc: 0.16, manual: false, bundleWith: "w_load_b" },
    { id: "w_load_star", title: "Load Star Neutral → Main Neutral Bus", from: "LOAD_N_BUS", to: "BUS_N_1", color: WIRE_COLORS.NEUTRAL, arc: 0.22, manual: false, bundleWith: "w_load_r" },

    // 7. 16x2 I2C LCD, PIEZO BUZZER & STATUS LEDs
    { id: "w_lcd_sda",  title: "16×2 LCD SDA → ESP32 GPIO 21", from: "LCD_SDA", to: "ESP32_D21", color: WIRE_COLORS.SIG_VOLT, arc: 0.40, manual: true },
    { id: "w_lcd_scl",  title: "16×2 LCD SCL → ESP32 GPIO 22", from: "LCD_SCL", to: "ESP32_D22", color: WIRE_COLORS.SIG_VOLT, arc: 0.44, manual: true },
    { id: "w_buz_pos",  title: "ESP32 GPIO 14 → Piezo Buzzer (+)", from: "ESP32_D14", to: "BUZZER_POS", color: WIRE_COLORS.ALERT_PINK, arc: 0.38, manual: true },
    { id: "w_ledg_pos", title: "ESP32 GPIO 12 → Green Healthy LED (+)", from: "ESP32_D12", to: "LED_GREEN_POS", color: WIRE_COLORS.ALERT_WHITE, arc: 0.34, manual: true },
    { id: "w_ledr_pos", title: "ESP32 GPIO 13 → Red Fault LED (+)", from: "ESP32_D13", to: "LED_RED_POS", color: WIRE_COLORS.ALERT_PINK, arc: 0.30, manual: true },

    // Auxiliary 5V & GND Module Bus Harnesses (bundled with ESP32 5V / GND steps)
    { id: "w_acs_r_5v",   title: "5V Rail → ACS712_R VCC", from: "RAIL_5V_SENS", to: "ACS_R_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.24, manual: false, bundleWith: "w_esp_5v" },
    { id: "w_acs_y_5v",   title: "5V Rail → ACS712_Y VCC", from: "RAIL_5V_SENS", to: "ACS_Y_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.28, manual: false, bundleWith: "w_esp_5v" },
    { id: "w_acs_b_5v",   title: "5V Rail → ACS712_B VCC", from: "RAIL_5V_SENS", to: "ACS_B_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.32, manual: false, bundleWith: "w_esp_5v" },
    { id: "w_zmpt_r_5v",  title: "5V Rail → ZMPT101B_R VCC", from: "RAIL_5V_SENS", to: "ZMPT_R_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.26, manual: false, bundleWith: "w_esp_5v" },
    { id: "w_zmpt_y_5v",  title: "5V Rail → ZMPT101B_Y VCC", from: "RAIL_5V_SENS", to: "ZMPT_Y_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.30, manual: false, bundleWith: "w_esp_5v" },
    { id: "w_zmpt_b_5v",  title: "5V Rail → ZMPT101B_B VCC", from: "RAIL_5V_SENS", to: "ZMPT_B_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.34, manual: false, bundleWith: "w_esp_5v" },
    { id: "w_rel_5v",     title: "5V Rail → Relay VCC", from: "RAIL_5V_REL", to: "RELAY_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.42, manual: false, bundleWith: "w_esp_5v" },
    { id: "w_lcd_5v",     title: "5V Rail → 16×2 LCD VCC", from: "RAIL_5V_REL", to: "LCD_VCC", color: WIRE_COLORS.VCC_5V, arc: 0.48, manual: false, bundleWith: "w_esp_5v" },

    { id: "w_acs_r_gnd",  title: "GND Rail → ACS712_R GND", from: "RAIL_GND_SENS", to: "ACS_R_GND", color: WIRE_COLORS.GND, arc: 0.20, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_acs_y_gnd",  title: "GND Rail → ACS712_Y GND", from: "RAIL_GND_SENS", to: "ACS_Y_GND", color: WIRE_COLORS.GND, arc: 0.24, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_acs_b_gnd",  title: "GND Rail → ACS712_B GND", from: "RAIL_GND_SENS", to: "ACS_B_GND", color: WIRE_COLORS.GND, arc: 0.28, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_zmpt_r_gnd", title: "GND Rail → ZMPT101B_R GND", from: "RAIL_GND_SENS", to: "ZMPT_R_GND", color: WIRE_COLORS.GND, arc: 0.22, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_zmpt_y_gnd", title: "GND Rail → ZMPT101B_Y GND", from: "RAIL_GND_SENS", to: "ZMPT_Y_GND", color: WIRE_COLORS.GND, arc: 0.26, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_zmpt_b_gnd", title: "GND Rail → ZMPT101B_B GND", from: "RAIL_GND_SENS", to: "ZMPT_B_GND", color: WIRE_COLORS.GND, arc: 0.30, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_rel_gnd",    title: "GND Rail → Relay GND", from: "RAIL_GND_REL", to: "RELAY_GND", color: WIRE_COLORS.GND, arc: 0.38, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_lcd_gnd",    title: "GND Rail → 16×2 LCD GND", from: "RAIL_GND_REL", to: "LCD_GND", color: WIRE_COLORS.GND, arc: 0.42, manual: false, bundleWith: "w_esp_gnd" },
    { id: "w_buz_gnd",    title: "GND Rail → Piezo Buzzer (-)", from: "RAIL_GND_ALRT", to: "BUZZER_NEG", color: WIRE_COLORS.GND, arc: 0.24, manual: false, bundleWith: "w_buz_pos" },
    { id: "w_ledg_gnd",   title: "GND Rail → Green LED (-)", from: "RAIL_GND_ALRT", to: "LED_GREEN_NEG", color: WIRE_COLORS.GND, arc: 0.20, manual: false, bundleWith: "w_ledg_pos" },
    { id: "w_ledr_gnd",   title: "GND Rail → Red LED (-)", from: "RAIL_GND_ALRT", to: "LED_RED_NEG", color: WIRE_COLORS.GND, arc: 0.18, manual: false, bundleWith: "w_ledr_pos" }
  ];

  // Front Fault Board Switch Wiring (toggled via "Show Switch Wiring" & included in Auto-Assemble)
  const SWITCH_WIRING_CONNECTIONS = [
    // Star Neutral N -> Fault Panel A Neutral Bus -> Fault Panel B Reference Neutral
    { id: "sw_n_bus",  title: "Star Neutral N → Fault PCB Neutral Bus (N)", from: "BUS_N_FAULT", to: "FAULT_A_N_BUS", color: WIRE_COLORS.NEUTRAL, arc: 0.26, routeBias: -0.35 },
    { id: "sw_n_tie",  title: "Fault Panel A Neutral → Panel B Neutral", from: "FAULT_A_N_BUS", to: "FAULT_B_N_TIE", color: WIRE_COLORS.NEUTRAL, arc: 0.14 },

    // 2 km Tower Taps (R, Y, B) -> Fault Panel A 2 km Column -> 10 Ω Limiter -> Switches
    { id: "sw_2k_r",   title: "2 km Tower Tap R → 2 km 10 Ω Limiter In", from: "TOWER_2KM_TAP_R", to: "FAULT_2KM_R_IN", color: WIRE_COLORS.PHASE_R, arc: 0.35, routeBias: -0.6 },
    { id: "sw_2k_y",   title: "2 km Tower Tap Y → 2 km L-L / L-L-G / 3-Ph SW", from: "TOWER_2KM_TAP_Y", to: "FAULT_2KM_Y_IN", color: WIRE_COLORS.PHASE_Y, arc: 0.38, routeBias: -0.55 },
    { id: "sw_2k_b",   title: "2 km Tower Tap B → 2 km 3-Phase SW", from: "TOWER_2KM_TAP_B", to: "FAULT_2KM_B_IN", color: WIRE_COLORS.PHASE_B, arc: 0.41, routeBias: -0.50 },
    { id: "sw_2k_lg",  title: "2 km 10 Ω Limiter → L-G Switch", from: "FAULT_2KM_R_LIM", to: "FAULT_2KM_SW_LG", color: WIRE_COLORS.PHASE_R, arc: 0.10 },
    { id: "sw_2k_ll",  title: "2 km L-G Bus → L-L Switch", from: "FAULT_2KM_SW_LG", to: "FAULT_2KM_SW_LL", color: WIRE_COLORS.PHASE_Y, arc: 0.10 },
    { id: "sw_2k_llg", title: "2 km L-L Bus → L-L-G Switch", from: "FAULT_2KM_SW_LL", to: "FAULT_2KM_SW_LLG", color: WIRE_COLORS.NEUTRAL, arc: 0.10 },
    { id: "sw_2k_lll", title: "2 km L-L-G Bus → 3-Phase Switch", from: "FAULT_2KM_SW_LLG", to: "FAULT_2KM_SW_LLL", color: WIRE_COLORS.PHASE_B, arc: 0.10 },

    // 4 km Tower Taps (R, Y, B) -> Fault Panel A 4 km Column -> 10 Ω Limiter -> Switches
    { id: "sw_4k_r",   title: "4 km Tower Tap R → 4 km 10 Ω Limiter In", from: "TOWER_4KM_TAP_R", to: "FAULT_4KM_R_IN", color: WIRE_COLORS.PHASE_R, arc: 0.35, routeBias: 0.6 },
    { id: "sw_4k_y",   title: "4 km Tower Tap Y → 4 km L-L / L-L-G / 3-Ph SW", from: "TOWER_4KM_TAP_Y", to: "FAULT_4KM_Y_IN", color: WIRE_COLORS.PHASE_Y, arc: 0.38, routeBias: 0.65 },
    { id: "sw_4k_b",   title: "4 km Tower Tap B → 4 km 3-Phase SW", from: "TOWER_4KM_TAP_B", to: "FAULT_4KM_B_IN", color: WIRE_COLORS.PHASE_B, arc: 0.41, routeBias: 0.70 },
    { id: "sw_4k_lg",  title: "4 km 10 Ω Limiter → L-G Switch", from: "FAULT_4KM_R_LIM", to: "FAULT_4KM_SW_LG", color: WIRE_COLORS.PHASE_R, arc: 0.10 },
    { id: "sw_4k_ll",  title: "4 km L-G Bus → L-L Switch", from: "FAULT_4KM_SW_LG", to: "FAULT_4KM_SW_LL", color: WIRE_COLORS.PHASE_Y, arc: 0.10 },
    { id: "sw_4k_llg", title: "4 km L-L Bus → L-L-G Switch", from: "FAULT_4KM_SW_LL", to: "FAULT_4KM_SW_LLG", color: WIRE_COLORS.NEUTRAL, arc: 0.10 },
    { id: "sw_4k_lll", title: "4 km L-L-G Bus → 3-Phase Switch", from: "FAULT_4KM_SW_LLG", to: "FAULT_4KM_SW_LLL", color: WIRE_COLORS.PHASE_B, arc: 0.10 },

    // 6 km Tower Taps (R, Y, B) -> Fault Panel A 6 km Column -> 10 Ω Limiter -> Switches
    { id: "sw_6k_r",   title: "6 km Tower Tap R → 6 km 10 Ω Limiter In", from: "TOWER_6KM_TAP_R", to: "FAULT_6KM_R_IN", color: WIRE_COLORS.PHASE_R, arc: 0.35, routeBias: 0.85 },
    { id: "sw_6k_y",   title: "6 km Tower Tap Y → 6 km L-L / L-L-G / 3-Ph SW", from: "TOWER_6KM_TAP_Y", to: "FAULT_6KM_Y_IN", color: WIRE_COLORS.PHASE_Y, arc: 0.38, routeBias: 0.90 },
    { id: "sw_6k_b",   title: "6 km Tower Tap B → 6 km 3-Phase SW", from: "TOWER_6KM_TAP_B", to: "FAULT_6KM_B_IN", color: WIRE_COLORS.PHASE_B, arc: 0.41, routeBias: 0.95 },
    { id: "sw_6k_lg",  title: "6 km 10 Ω Limiter → L-G Switch", from: "FAULT_6KM_R_LIM", to: "FAULT_6KM_SW_LG", color: WIRE_COLORS.PHASE_R, arc: 0.10 },
    { id: "sw_6k_ll",  title: "6 km L-G Bus → L-L Switch", from: "FAULT_6KM_SW_LG", to: "FAULT_6KM_SW_LL", color: WIRE_COLORS.PHASE_Y, arc: 0.10 },
    { id: "sw_6k_llg", title: "6 km L-L Bus → L-L-G Switch", from: "FAULT_6KM_SW_LL", to: "FAULT_6KM_SW_LLG", color: WIRE_COLORS.NEUTRAL, arc: 0.10 },
    { id: "sw_6k_lll", title: "6 km L-L-G Bus → 3-Phase Switch", from: "FAULT_6KM_SW_LLG", to: "FAULT_6KM_SW_LLL", color: WIRE_COLORS.PHASE_B, arc: 0.10 },

    // Series Open-Conductor Break-Wires from 2 km, 4 km, 6 km Phase R Taps to Panel B
    { id: "sw_open_2k", title: "2 km Phase R → Open-Conductor Series SW", from: "TOWER_2KM_TAP_R", to: "FAULT_B_OPEN_2KM", color: WIRE_COLORS.PHASE_R, arc: 0.44, routeBias: 0.75 },
    { id: "sw_open_4k", title: "4 km Phase R → Open-Conductor Series SW", from: "TOWER_4KM_TAP_R", to: "FAULT_B_OPEN_4KM", color: WIRE_COLORS.PHASE_R, arc: 0.46, routeBias: 0.85 },
    { id: "sw_open_6k", title: "6 km Phase R → Open-Conductor Series SW", from: "TOWER_6KM_TAP_R", to: "FAULT_B_OPEN_6KM", color: WIRE_COLORS.PHASE_R, arc: 0.48, routeBias: 0.95 }
  ];

  // Physics Constants for Ohm's Law & Impedance Distance Estimation
  const PHYSICS = {
    V_NOM: 12.0,
    I_NOM: 0.85,
    FREQ_NOM: 50.0,
    Z_PER_KM: 1.1,        // 2.2 Ω per 2 km span
    R_LIMIT_FAULT: 10.0,  // 10 Ω current-limiting resistor on fault panel
    R_LOAD: 12.0 / 0.85   // ~14.1176 Ω per phase bulb load
  };

  FW.WIRE_COLORS = WIRE_COLORS;
  FW.PIN_METADATA = PIN_METADATA;
  FW.WIRING_CONNECTIONS = WIRING_CONNECTIONS;
  FW.SWITCH_WIRING_CONNECTIONS = SWITCH_WIRING_CONNECTIONS;
  FW.PHYSICS = PHYSICS;
})(window.FeederWorkbench);
