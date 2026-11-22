#AquaSense
**AquaSense (formerly SpecVeda)**
Autonomous Floating Multi-Parameter Water Quality & Spectroradiometric Monitoring Platform

📌 OverviewAquaSense is an autonomous, floating IoT and spectral sensing platform engineered for continuous, real-time monitoring of inland aquaculture ponds, reservoirs, and municipal water bodies. By combining conventional electrochemical/physical water quality probes with multi-channel optical spectroradiometry, AquaSense provides early detection of algal blooms, turbidity shifts, and oxygen depletion—helping aquaculture farmers and water authorities prevent mass mortality events and optimize water management.

✨ **Key Features**

* Multi-Parameter Water Quality Sensing: Real-time tracking of critical aquatic health indicators including Dissolved Oxygen ($DO$), Total Dissolved Solids ($TDS$), and water temperature.

* Optical & Spectroradiometric Analysis: Onboard spectral reflectance and colorimetry sensing to detect chlorophyll-a concentrations, suspended solids, and early-stage algal blooms without chemical reagents.

* Edge Computing & Telemetry: Dual-controller architecture pairing real-time sensor polling (ESP32) with edge data processing, logging, and cloud synchronization (Raspberry Pi 4B).

* Geospatial Mapping: Integrated GPS module for geo-tagged water quality profiling across large ponds and reservoirs.

* Automated Cloud Alerts: Instant threshold-based notifications and automated health reporting for farm operators.

🛠️ Hardware Architecture

**Core Compute & Communication**

Primary Edge Processor: Raspberry Pi 4 Model B (Data aggregation, spectral processing, cloud uplink)
Real-Time Sensor Node: ESP32 Microcontroller (Low-level analog/digital sensor interfacing & actuation)
Location Tracking: GPS Module (NMEA spatial coordinates)

**Sensor Array**


<img width="672" height="349" alt="Screenshot 2026-11-22 at 2 14 36 PM" src="https://github.com/user-attachments/assets/1509c412-7913-477e-9ba3-a9174d4e14ca" />

🏗️ System Workflow[ Environmental Sensors & Spectrometers ]
                   │
                   ▼
      [ ESP32 Sensor Acquisition ]
                   │ (Serial / UART)
                   ▼
 [ Raspberry Pi 4B Edge Processing & GPS Tagging ]
                   │ (MQTT / HTTPS)
                   ▼
   [ Cloud Dashboard & Automated SMS/App Alerts ]
🚀 Getting StartedPrerequisitesPython 3.9+ (on Raspberry Pi OS)Arduino IDE / PlatformIO (for ESP32 firmware)Required Python libraries: pyserial, smbus2, requests, paho-mqtt, numpyInstallation & SetupClone the repository:git clone https://github.com/yourusername/AquaSense.git
cd AquaSense
Flash the ESP32 Firmware:Open firmware/esp32_sensor_node/esp32_sensor_node.ino in Arduino IDE or PlatformIO.Install dependencies (Adafruit_TCS34725, SparkFun_AS7265x).Upload to the ESP32 board.Set up the Raspberry Pi Edge Node:cd edge_node
pip install -r requirements.txt
Configure Environment Variables:
Create a .env file in the root directory with your cloud API keys and alert thresholds:CLOUD_API_ENDPOINT="https://your-telemetry-endpoint.com/api/data"
API_KEY="your_api_key_here"
DO_MIN_THRESHOLD=4.0
TEMP_MAX_THRESHOLD=32.0
Run the Telemetry Service:python3 main.py
📂 Repository StructureAquaSense/
├── docs/                  # Architecture diagrams, sensor calibration notes, & pitch decks
├── firmware/              # ESP32 C++ source code for sensor polling
├── edge_node/             # Raspberry Pi Python scripts for spectral processing & cloud sync
├── hardware/              # Enclosure CAD files, wiring schematics, & BOM
└── README.md              # Project documentation
🏆 Milestones & ValidationField & Stakeholder Validation: Designed around direct field requirements gathered from inland aquaculture stakeholders in the Belagavi region, Karnataka.Industry Showcase: Exhibited and validated the hardware prototype at Agricon India 2026 (Bengaluru).Academic & Innovation Recognition: Reviewed by faculty at IIT; selected/pitched across innovation programs including NAIN 2.0, KRISHIK-ABI, and UDAAN 2026.🔮 Future Roadmap[ ] Integration of autonomous thruster/waypoint navigation for grid-based pond scanning.[ ] On-device ML inference model on Raspberry Pi for predictive $DO$ crash forecasting.[ ] Solar power harvesting and MPPT battery management for multi-week autonomous deployment.🤝 Contributing & LicenseContributions, hardware feedback, and calibration datasets are welcome! Feel free to open an issue or submit a pull request.This project is licensed under the MIT License - see the LICENSE file for details.
