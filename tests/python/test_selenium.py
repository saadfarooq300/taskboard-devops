"""Selenium: add a task and view it in the list."""
import os
import uuid

import pytest
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as ec
from selenium.webdriver.support.ui import WebDriverWait

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8080")


@pytest.fixture
def driver():
    options = webdriver.ChromeOptions()
    options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    # The site uses HTTP only, so stop Chrome from trying HTTPS first.
    options.add_argument("--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable")
    browser = webdriver.Chrome(options=options)
    yield browser
    browser.quit()


def test_add_and_view_task(driver):
    wait = WebDriverWait(driver, 10)
    driver.get(BASE_URL)
    driver.find_element(By.ID, "username").send_keys(f"se-{uuid.uuid4().hex[:12]}")
    driver.find_element(By.ID, "password").send_keys("e2e-pass-1")
    driver.find_element(By.ID, "register").click()
    wait.until(ec.visibility_of_element_located((By.ID, "title"))).send_keys("Selenium task")
    driver.find_element(By.ID, "add-task").click()
    wait.until(ec.text_to_be_present_in_element((By.ID, "tasks"), "Selenium task"))
