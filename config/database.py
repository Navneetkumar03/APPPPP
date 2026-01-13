import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv
from urllib.parse import quote

load_dotenv()

class Config:
    DB_USER = os.getenv("DB_USER")
    DB_PASSWORD = os.getenv("DB_PASSWORD")
    DB_HOST = os.getenv("DB_HOST")
    DB_PORT = os.getenv("DB_PORT", "5432")
    DB_NAME = os.getenv("DB_NAME")
    SCHEMA = os.getenv("DB_SCHEMA", "gis_admin")
    TABLE = os.getenv("DB_TABLE", "api_bridge_orn")
    
    @staticmethod
    def get_database_url():
        # URL-encode the password to handle special characters like @
        encoded_password = quote(Config.DB_PASSWORD, safe='')
        return (
            f"postgresql+psycopg2://{Config.DB_USER}:{encoded_password}"
            f"@{Config.DB_HOST}:{Config.DB_PORT}/{Config.DB_NAME}"
        )

DATABASE_URL = Config.get_database_url()

# SQLAlchemy engine
engine = create_engine(DATABASE_URL, echo=False)

# Session factory
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

# Dependency (FastAPI / Flask generator-style)
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

print("DB HOST:", Config.DB_HOST)
print("DATABASE URL:", DATABASE_URL)