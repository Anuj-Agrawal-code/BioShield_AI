
from pathlib import Path
import joblib


# Project directory
BASE_DIR = Path(__file__).resolve().parent.parent

# Model package location
MODEL_PATH = BASE_DIR / "models" / "BioShield_model_package.pkl"


class BioShieldModelService:

    def __init__(self):
        self.model_package = None
        self.load_models()

    def load_models(self):
        """Load all trained BioShield models."""

        if not MODEL_PATH.exists():
            raise FileNotFoundError(
                f"Model package not found: {MODEL_PATH}"
            )

        self.model_package = joblib.load(MODEL_PATH)

        print("BioShield AI models loaded successfully!")

    def get_forecaster(self, horizon):
        """Get the temperature forecasting pipeline."""

        key = f"{horizon}_min"

        return self.model_package[
            "temperature_forecasters"
        ][key]["model_pipeline"]

    def get_risk_classifier(self):
        """Get the shipment risk classifier."""

        return self.model_package[
            "risk_classifier"
        ]["model_pipeline"]

    def get_risk_threshold(self):
        """Get the configured risk threshold."""

        return self.model_package[
            "risk_classifier"
        ]["threshold"]


# Create service instance
model_service = BioShieldModelService()
