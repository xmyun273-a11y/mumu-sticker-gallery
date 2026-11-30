from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, Column, Integer, String, Text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
import json
import os
import secrets

# 可选：如果装了 python-dotenv，就自动读取同目录下的 .env
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# --- 配置（全部可用环境变量覆盖，示例见 .env.example）---
SECRET_KEY = os.getenv("SECRET_KEY", "")
if not SECRET_KEY:
    # 没配密钥时随机生成一枚：进程重启后旧 token 全部失效。
    # 安全，但每次重启都要重新登录 —— 生产环境务必在环境变量里配好。
    SECRET_KEY = secrets.token_urlsafe(48)
    print("[warn] 未设置 SECRET_KEY，已临时生成随机密钥。")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", str(60 * 24 * 7)))

# 允许跨域的前端来源，多个用英文逗号分隔；默认 * 便于本地调试
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

# --- 数据库初始化 (SQLite) ---
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./sticker_gallery.db")
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False} if SQLALCHEMY_DATABASE_URL.startswith("sqlite") else {},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    # 直接存前端传过来的 JSON 字符串，包含 images 和 categories
    data = Column(Text, default='{"version": "1.0", "images": [], "categories": ["默认"]}')

Base.metadata.create_all(bind=engine)

# --- 工具函数 ---
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/login")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(status_code=401, detail="身份验证失败")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise credentials_exception
    return user

# --- FastAPI 实例 ---
app = FastAPI()

# 允许跨域（来源由 CORS_ORIGINS 环境变量控制）
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    # 规范要求：来源为通配符 * 时不能同时允许携带凭证
    allow_credentials=CORS_ORIGINS != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- 接口路由 ---

@app.post("/api/register")
def register(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.username == form_data.username).first()
    if db_user:
        raise HTTPException(status_code=400, detail="用户名已存在")
    
    new_user = User(
        username=form_data.username, 
        hashed_password=get_password_hash(form_data.password)
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return {"message": "注册成功"}

@app.post("/api/login")
def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    
    access_token = create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}

# 获取当前登录用户的数据
@app.get("/api/data")
def get_data(current_user: User = Depends(get_current_user)):
    return json.loads(current_user.data)

# 保存当前登录用户的数据
@app.post("/api/data")
def save_data(data: dict, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current_user.data = json.dumps(data, ensure_ascii=False)
    db.commit()
    return {"message": "保存成功"}