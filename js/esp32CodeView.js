/* ==========================================================================
   esp32CodeView.js — Syntax-Highlighted Arduino/C++ Firmware Reference
   ========================================================================== */

window.FeederWorkbench = window.FeederWorkbench || {};

(function (FW) {
  const ESP32_FIRMWARE_CODE = `/*
 * ============================================================================
 *  IoT-Enabled Smart Distribution Feeder Fault Detection, Isolation,
 *  and Real-Time Web SCADA Monitoring System — ESP32 DevKit V1 Firmware
 * ============================================================================
 *  Department of Electrical Engineering, Government College of Engineering, Yavatmal
 *  Group No. 9 (2026-27) | Guided by: Dr. U. V. Dongare
 *
 *  EXACT HARDWARE PIN MAPPING:
 *    ZMPT101B Voltage Sensors : R -> GPIO 36 (VP), Y -> GPIO 39 (VN), B -> GPIO 34
 *    ACS712 Current Sensors   : R -> GPIO 35,      Y -> GPIO 32,      B -> GPIO 33
 *    4-Ch Relay Module (NC)   : IN1 -> GPIO 25,    IN2 -> GPIO 26,    IN3 -> GPIO 27
 *    16x2 I2C LCD (0x27)      : SDA -> GPIO 21,    SCL -> GPIO 22
 *    5V Active Piezo Buzzer   : (+) -> GPIO 14
 *    Status Indicator LEDs    : Green Healthy -> GPIO 12 | Red Fault -> GPIO 13
 */

#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// -------------------- 1. PIN DEFINITIONS --------------------
#define PIN_VOLT_R      36  // ADC1_CH0 (VP) <- ZMPT101B_R OUT
#define PIN_VOLT_Y      39  // ADC1_CH3 (VN) <- ZMPT101B_Y OUT
#define PIN_VOLT_B      34  // ADC1_CH6      <- ZMPT101B_B OUT

#define PIN_CURR_R      35  // ADC1_CH7      <- ACS712_R OUT
#define PIN_CURR_Y      32  // ADC1_CH4      <- ACS712_Y OUT
#define PIN_CURR_B      33  // ADC1_CH5      <- ACS712_B OUT

#define PIN_RELAY_R     25  // Relay CH1 IN1 (Phase R Breaker)
#define PIN_RELAY_Y     26  // Relay CH2 IN2 (Phase Y Breaker)
#define PIN_RELAY_B     27  // Relay CH3 IN3 (Phase B Breaker)

#define PIN_BUZZER      14  // 5V Active Piezo Buzzer (+)
#define PIN_LED_GREEN   12  // Green Healthy Indicator LED (+ via 220 Ohm)
#define PIN_LED_RED     13  // Red Fault Indicator LED (+ via 220 Ohm)

// Relay Logic: Active-LOW module energized (CLOSED via COM-NC) on LOW,
// driven HIGH to open NC contact & isolate faulted phase.
#define RELAY_CLOSE     LOW
#define RELAY_TRIP      HIGH

// -------------------- 2. FEEDER & CALIBRATION CONSTANTS --------------------
const float V_NOMINAL        = 12.00f;   // 12V AC Star Secondary (Phase-to-Neutral)
const float I_NOMINAL        = 0.85f;    // Nominal 12V load bulb current (A)
const float Z_PER_KM         = 1.10f;    // 2.2 Ohm wire-wound resistor per 2 km span
const float OVER_CURR_LIMIT  = 0.92f;    // Overcurrent fault threshold (A) > 0.85A nominal
const float OPEN_CURR_LIMIT  = 0.12f;    // Open-conductor low-current threshold (A)
const float OVER_VOLT_LIMIT  = 13.40f;   // +12% Over-voltage trip threshold (V)
const float UNDER_VOLT_LIMIT = 10.50f;   // -12% Under-voltage trip threshold (V)

const float ZMPT_SCALE       = 0.0158f;  // Calibrated RMS voltage multiplier
const float ACS_SENSITIVITY  = 0.185f;   // ACS712-05B: 185 mV/A (0.100 for 20A)

// Local Wi-Fi Credentials for Embedded Web SCADA Server
const char* WIFI_SSID = "SmartFeeder_SCADA_G9";
const char* WIFI_PASS = "GCOEY_EE_2026";

LiquidCrystal_I2C lcd(0x27, 16, 2);
WebServer server(80);

// -------------------- 3. TELEMETRY & FAULT STATE --------------------
struct PhaseTelemetry {
  float vRms;
  float iRms;
  bool  tripped;
};

PhaseTelemetry phR = {12.0f, 0.85f, false};
PhaseTelemetry phY = {12.0f, 0.85f, false};
PhaseTelemetry phB = {12.0f, 0.85f, false};

String activeFaultType = "HEALTHY";
float  predictedDistKm = 0.0f;
bool   systemTripped   = false;

// -------------------- 4. TRUE RMS AC SAMPLING LOOP --------------------
float sampleAcRms(int adcPin, float scaleFactor, bool isCurrent) {
  const uint32_t sampleWindowMs = 200; // 10 cycles @ 50 Hz
  uint32_t startMs = millis();
  double sumSq = 0.0;
  uint32_t count = 0;

  // Estimate DC midpoint (~1.65V -> ~2048 ADC counts)
  double dcSum = 0.0;
  for (int k = 0; k < 64; k++) {
    dcSum += analogRead(adcPin);
  }
  double dcOffset = dcSum / 64.0;

  while (millis() - startMs < sampleWindowMs) {
    double raw = (double)analogRead(adcPin) - dcOffset;
    double volts = (raw / 4095.0) * 3.3;
    double val = isCurrent ? (volts / scaleFactor) : (volts * scaleFactor * 100.0);
    sumSq += val * val;
    count++;
  }
  if (count == 0) return 0.0f;
  return (float)sqrt(sumSq / (double)count);
}

// -------------------- 5. OHM'S LAW DISTANCE ESTIMATOR --------------------
float computeFaultDistanceKm(float vFault, float iFault) {
  if (iFault < 0.15f) return 0.0f;
  float dist = (V_NOMINAL - vFault) / (iFault * Z_PER_KM);
  return constrain(dist, 0.0f, 6.50f);
}

// -------------------- 6. 6-CLASS FAULT CLASSIFICATION & TRIPPING --------------------
void evaluateProtection() {
  bool ocR = phR.iRms > OVER_CURR_LIMIT;
  bool ocY = phY.iRms > OVER_CURR_LIMIT;
  bool ocB = phB.iRms > OVER_CURR_LIMIT;

  bool openR = (phR.iRms < OPEN_CURR_LIMIT) && (phR.vRms >= 10.5f);
  bool ovAll = (phR.vRms > OVER_VOLT_LIMIT) || (phY.vRms > OVER_VOLT_LIMIT) || (phB.vRms > OVER_VOLT_LIMIT);
  bool uvAll = (!ocR && !ocY && !ocB) &&
               ((phR.vRms < UNDER_VOLT_LIMIT) || (phY.vRms < UNDER_VOLT_LIMIT) || (phB.vRms < UNDER_VOLT_LIMIT));

  if (ocR && ocY && ocB) {
    activeFaultType = "3-PHASE FAULT (R-Y-B)";
    phR.tripped = phY.tripped = phB.tripped = true;
    predictedDistKm = computeFaultDistanceKm(phR.vRms, phR.iRms);
    systemTripped = true;
  } else if (ocR && ocY && (phR.vRms < 9.5f && phY.vRms < 9.5f)) {
    activeFaultType = "L-L-G FAULT (R-Y-N)";
    phR.tripped = phY.tripped = true;
    predictedDistKm = computeFaultDistanceKm(phR.vRms, phR.iRms);
    systemTripped = true;
  } else if (ocR && ocY) {
    activeFaultType = "L-L FAULT (R-Y)";
    phR.tripped = phY.tripped = true;
    predictedDistKm = computeFaultDistanceKm(phR.vRms, phR.iRms);
    systemTripped = true;
  } else if (ocR) {
    activeFaultType = "L-G FAULT (R-N)";
    phR.tripped = true;
    predictedDistKm = computeFaultDistanceKm(phR.vRms, phR.iRms);
    systemTripped = true;
  } else if (openR) {
    activeFaultType = "OPEN CONDUCTOR (PHASE R)";
    phR.tripped = true;
    predictedDistKm = 2.0f;
    systemTripped = true;
  } else if (ovAll) {
    activeFaultType = "OVER-VOLTAGE (+15%)";
    phR.tripped = phY.tripped = phB.tripped = true;
    predictedDistKm = 0.0f;
    systemTripped = true;
  } else if (uvAll) {
    activeFaultType = "UNDER-VOLTAGE (-15%)";
    phR.tripped = phY.tripped = phB.tripped = true;
    predictedDistKm = 0.0f;
    systemTripped = true;
  }

  // Drive 4-Channel Relay Breaker Outputs
  digitalWrite(PIN_RELAY_R, phR.tripped ? RELAY_TRIP : RELAY_CLOSE);
  digitalWrite(PIN_RELAY_Y, phY.tripped ? RELAY_TRIP : RELAY_CLOSE);
  digitalWrite(PIN_RELAY_B, phB.tripped ? RELAY_TRIP : RELAY_CLOSE);

  // Drive Status LEDs & Active Piezo Buzzer
  digitalWrite(PIN_LED_GREEN, systemTripped ? LOW : HIGH);
  digitalWrite(PIN_LED_RED,   systemTripped ? ((millis() / 250) % 2) : LOW);
  digitalWrite(PIN_BUZZER,    systemTripped ? HIGH : LOW);
}

// -------------------- 7. 16x2 I2C LCD UPDATE --------------------
void updateLocalLcd() {
  lcd.clear();
  if (!systemTripped) {
    lcd.setCursor(0, 0);
    lcd.print("SYSTEM HEALTHY");
    lcd.setCursor(0, 1);
    lcd.print(String(phR.vRms, 1) + "V 50Hz OK");
  } else {
    lcd.setCursor(0, 0);
    lcd.print(activeFaultType.substring(0, 16));
    lcd.setCursor(0, 1);
    lcd.print("LOC:" + String(predictedDistKm, 2) + "km TRIP");
  }
}

// -------------------- 8. LOCAL WEB SCADA JSON TELEMETRY ENDPOINT --------------------
void handleScadaJson() {
  String json = "{";
  json += "\\"status\\":\\"" + String(systemTripped ? "FAULT" : "HEALTHY") + "\\",";
  json += "\\"faultType\\":\\"" + activeFaultType + "\\",";
  json += "\\"distanceKm\\":" + String(predictedDistKm, 2) + ",";
  json += "\\"freqHz\\":50.00,";
  json += "\\"phases\\":{";
  json += "\\"R\\":{\\"v\\":" + String(phR.vRms, 2) + ",\\"i\\":" + String(phR.iRms, 2) + ",\\"tripped\\":" + String(phR.tripped ? "true" : "false") + "},";
  json += "\\"Y\\":{\\"v\\":" + String(phY.vRms, 2) + ",\\"i\\":" + String(phY.iRms, 2) + ",\\"tripped\\":" + String(phY.tripped ? "true" : "false") + "},";
  json += "\\"B\\":{\\"v\\":" + String(phB.vRms, 2) + ",\\"i\\":" + String(phB.iRms, 2) + ",\\"tripped\\":" + String(phB.tripped ? "true" : "false") + "}";
  json += "}}";
  server.send(200, "application/json", json);
}

void handleBreakerReset() {
  phR.tripped = phY.tripped = phB.tripped = false;
  systemTripped = false;
  activeFaultType = "HEALTHY";
  predictedDistKm = 0.0f;
  evaluateProtection();
  updateLocalLcd();
  server.send(200, "application/json", "{\\"reset\\":true}");
}

// -------------------- 9. SETUP & MAIN LOOP --------------------
void setup() {
  Serial.begin(115200);
  analogReadResolution(12);

  pinMode(PIN_RELAY_R, OUTPUT);
  pinMode(PIN_RELAY_Y, OUTPUT);
  pinMode(PIN_RELAY_B, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);

  digitalWrite(PIN_RELAY_R, RELAY_CLOSE);
  digitalWrite(PIN_RELAY_Y, RELAY_CLOSE);
  digitalWrite(PIN_RELAY_B, RELAY_CLOSE);
  digitalWrite(PIN_LED_GREEN, HIGH);
  digitalWrite(PIN_LED_RED, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  Wire.begin(21, 22);
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("SMART FEEDER G9");
  lcd.setCursor(0, 1);
  lcd.print("INITIALIZING...");

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  server.on("/api/telemetry", HTTP_GET, handleScadaJson);
  server.on("/api/reset", HTTP_POST, handleBreakerReset);
  server.begin();
}

void loop() {
  server.handleClient();

  if (!systemTripped) {
    phR.vRms = sampleAcRms(PIN_VOLT_R, ZMPT_SCALE, false);
    phY.vRms = sampleAcRms(PIN_VOLT_Y, ZMPT_SCALE, false);
    phB.vRms = sampleAcRms(PIN_VOLT_B, ZMPT_SCALE, false);

    phR.iRms = sampleAcRms(PIN_CURR_R, ACS_SENSITIVITY, true);
    phY.iRms = sampleAcRms(PIN_CURR_Y, ACS_SENSITIVITY, true);
    phB.iRms = sampleAcRms(PIN_CURR_B, ACS_SENSITIVITY, true);

    evaluateProtection();
  } else {
    // Maintain flashing Red Fault LED while awaiting lineman inspection / reset
    digitalWrite(PIN_LED_RED, (millis() / 250) % 2);
  }

  static uint32_t lastLcdMs = 0;
  if (millis() - lastLcdMs > 600) {
    updateLocalLcd();
    lastLcdMs = millis();
  }
}
`;

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // Lightweight C++ syntax highlighter
  function highlightCpp(code) {
    const escaped = escapeHtml(code);
    const tokenRegex = /(\/\*[\s\S]*?\*\/|\/\/.*$|"(?:\\.|[^"\\])*"|^\s*#\w+|\b(?:void|bool|int|float|double|uint32_t|const|struct|if|else|for|while|return|String|true|false|HIGH|LOW|OUTPUT|HTTP_GET|HTTP_POST)\b|\b\d+(?:\.\d+)?f?\b)/gm;

    return escaped.replace(tokenRegex, (match) => {
      if (match.startsWith("/*") || match.startsWith("//")) {
        return `<span class="tok-com">${match}</span>`;
      }
      if (match.startsWith('"')) {
        return `<span class="tok-str">${match}</span>`;
      }
      if (match.trimStart().startsWith("#")) {
        return `<span class="tok-pp">${match}</span>`;
      }
      if (/^\d/.test(match)) {
        return `<span class="tok-num">${match}</span>`;
      }
      if (/^(void|bool|int|float|double|uint32_t|String|struct)$/.test(match)) {
        return `<span class="tok-type">${match}</span>`;
      }
      return `<span class="tok-kw">${match}</span>`;
    });
  }

  function initEsp32CodeView() {
    const codeEl = document.getElementById("esp32CodeBlock");
    const copyBtn = document.getElementById("btnCopyFirmware");
    const copyLabel = document.getElementById("copyBtnText");

    if (codeEl) {
      codeEl.innerHTML = highlightCpp(ESP32_FIRMWARE_CODE);
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(ESP32_FIRMWARE_CODE);
          } else {
            const ta = document.createElement("textarea");
            ta.value = ESP32_FIRMWARE_CODE;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          if (copyLabel) copyLabel.textContent = "Copied to Clipboard!";
          setTimeout(() => {
            if (copyLabel) copyLabel.textContent = "Copy Firmware Code";
          }, 2200);
        } catch (_err) {
          if (copyLabel) copyLabel.textContent = "Copy Failed";
        }
      });
    }
  }

  FW.initEsp32CodeView = initEsp32CodeView;
})(window.FeederWorkbench);
