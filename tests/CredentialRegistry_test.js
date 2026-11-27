const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("CredentialRegistry", function () {
  const ID_1 = ethers.id("credential-1"); // bytes32
  const ID_2 = ethers.id("credential-2");
  const ID_UNKNOWN = ethers.id("never-issued");
  const HASH = ethers.keccak256(ethers.toUtf8Bytes("pretend these are the exact PDF bytes"));
  const TITLE = "Machine Learning Course";
  const ZERO_ADDRESS = ethers.ZeroAddress;
  const ZERO_BYTES32 = ethers.ZeroHash;

  async function deployFixture() {
    const [admin, issuer, student, outsider, otherIssuer] = await ethers.getSigners();
    const registry = await (await ethers.getContractFactory("CredentialRegistry")).deploy();
    await registry.waitForDeployment();
    await registry.connect(admin).addIssuer(issuer.address);
    return { registry, admin, issuer, student, outsider, otherIssuer };
  }

  async function issuedFixture() {
    const base = await deployFixture();
    await base.registry.connect(base.issuer).issueCredential(ID_1, base.student.address, HASH, TITLE);
    return base;
  }

  describe("deployment", function () {
    it("sets the deployer as admin", async function () {
      const { registry, admin } = await loadFixture(deployFixture);
      expect(await registry.owner()).to.equal(admin.address);
    });

    it("does not make the deployer an issuer automatically", async function () {
      const { registry, admin } = await loadFixture(deployFixture);
      expect(await registry.authorizedIssuers(admin.address)).to.equal(false);
    });
  });

  describe("issuer management", function () {
    it("admin can add an issuer and the event is emitted", async function () {
      const { registry, admin, otherIssuer } = await loadFixture(deployFixture);
      await expect(registry.connect(admin).addIssuer(otherIssuer.address))
        .to.emit(registry, "IssuerAdded")
        .withArgs(otherIssuer.address);
      expect(await registry.authorizedIssuers(otherIssuer.address)).to.equal(true);
    });

    it("rejects adding the same issuer twice", async function () {
      const { registry, admin, issuer } = await loadFixture(deployFixture);
      await expect(registry.connect(admin).addIssuer(issuer.address)).to.be.revertedWith(
        "Issuer is already authorized"
      );
    });

    it("rejects adding the zero address", async function () {
      const { registry, admin } = await loadFixture(deployFixture);
      await expect(registry.connect(admin).addIssuer(ZERO_ADDRESS)).to.be.revertedWith(
        "Issuer address cannot be zero"
      );
    });

    it("rejects addIssuer / removeIssuer from a non-admin", async function () {
      const { registry, issuer, outsider } = await loadFixture(deployFixture);
      await expect(registry.connect(outsider).addIssuer(outsider.address)).to.be.revertedWith(
        "Only the contract admin can do this"
      );
      await expect(registry.connect(outsider).removeIssuer(issuer.address)).to.be.revertedWith(
        "Only the contract admin can do this"
      );
    });

    it("admin can remove an issuer and the event is emitted", async function () {
      const { registry, admin, issuer } = await loadFixture(deployFixture);
      await expect(registry.connect(admin).removeIssuer(issuer.address))
        .to.emit(registry, "IssuerRemoved")
        .withArgs(issuer.address);
      expect(await registry.authorizedIssuers(issuer.address)).to.equal(false);
    });

    it("rejects removing the zero address", async function () {
      const { registry, admin } = await loadFixture(deployFixture);
      await expect(registry.connect(admin).removeIssuer(ZERO_ADDRESS)).to.be.revertedWith(
        "Issuer address cannot be zero"
      );
    });

    it("rejects removing a wallet that is not an issuer", async function () {
      const { registry, admin, outsider } = await loadFixture(deployFixture);
      await expect(registry.connect(admin).removeIssuer(outsider.address)).to.be.revertedWith(
        "Issuer is not authorized"
      );
    });
  });

  describe("issuing", function () {
    it("stores all seven fields correctly", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      await registry.connect(issuer).issueCredential(ID_1, student.address, HASH, TITLE);
      const issuedAt = await time.latest();

      const c = await registry.getCredential(ID_1);
      expect(c.credentialId).to.equal(ID_1);
      expect(c.studentAddress).to.equal(student.address);
      expect(c.issuerAddress).to.equal(issuer.address);
      expect(c.documentHash).to.equal(HASH);
      expect(c.title).to.equal(TITLE);
      expect(Number(c.issuedAt)).to.equal(issuedAt);
      expect(c.revoked).to.equal(false);
    });

    it("emits CredentialIssued", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      await expect(registry.connect(issuer).issueCredential(ID_1, student.address, HASH, TITLE))
        .to.emit(registry, "CredentialIssued")
        .withArgs(ID_1, student.address, issuer.address, HASH, TITLE, anyValue);
    });

    it("records issuerAddress as the caller (not a parameter)", async function () {
      const { registry, admin, otherIssuer, student } = await loadFixture(deployFixture);
      await registry.connect(admin).addIssuer(otherIssuer.address);
      await registry.connect(otherIssuer).issueCredential(ID_1, student.address, HASH, TITLE);
      expect((await registry.getCredential(ID_1)).issuerAddress).to.equal(otherIssuer.address);
    });

    it("adds the ID to the student's list (multiple credentials)", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      await registry.connect(issuer).issueCredential(ID_1, student.address, HASH, TITLE);
      await registry.connect(issuer).issueCredential(ID_2, student.address, HASH, "Python Course");
      expect(await registry.getCredentialsByStudent(student.address)).to.deep.equal([ID_1, ID_2]);
    });

    it("returns an empty list for a wallet with no credentials", async function () {
      const { registry, outsider } = await loadFixture(deployFixture);
      expect(await registry.getCredentialsByStudent(outsider.address)).to.deep.equal([]);
    });

    it("rejects issuance from an unauthorized wallet", async function () {
      const { registry, outsider, student } = await loadFixture(deployFixture);
      await expect(
        registry.connect(outsider).issueCredential(ID_1, student.address, HASH, TITLE)
      ).to.be.revertedWith("Caller is not an authorized issuer");
    });

    it("rejects issuance from the admin if the admin was never added as issuer", async function () {
      const { registry, admin, student } = await loadFixture(deployFixture);
      await expect(
        registry.connect(admin).issueCredential(ID_1, student.address, HASH, TITLE)
      ).to.be.revertedWith("Caller is not an authorized issuer");
    });

    it("rejects a duplicate credential ID", async function () {
      const { registry, issuer, student } = await loadFixture(issuedFixture);
      await expect(
        registry.connect(issuer).issueCredential(ID_1, student.address, HASH, TITLE)
      ).to.be.revertedWith("Credential ID has already been used");
    });

    it("rejects a zero credential ID", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      await expect(
        registry.connect(issuer).issueCredential(ZERO_BYTES32, student.address, HASH, TITLE)
      ).to.be.revertedWith("Credential ID cannot be zero");
    });

    it("rejects a zero student address", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await expect(
        registry.connect(issuer).issueCredential(ID_1, ZERO_ADDRESS, HASH, TITLE)
      ).to.be.revertedWith("Student address cannot be zero");
    });

    it("rejects a zero document hash", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      await expect(
        registry.connect(issuer).issueCredential(ID_1, student.address, ZERO_BYTES32, TITLE)
      ).to.be.revertedWith("Document hash cannot be zero");
    });

    it("rejects an empty title", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      await expect(
        registry.connect(issuer).issueCredential(ID_1, student.address, HASH, "")
      ).to.be.revertedWith("Title cannot be empty");
    });

    it("accepts a title of exactly 100 bytes and rejects 101", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      await registry.connect(issuer).issueCredential(ID_1, student.address, HASH, "a".repeat(100));
      await expect(
        registry.connect(issuer).issueCredential(ID_2, student.address, HASH, "a".repeat(101))
      ).to.be.revertedWith("Title must be at most 100 bytes");
    });

    it("measures the title limit in UTF-8 bytes, not characters", async function () {
      const { registry, issuer, student } = await loadFixture(deployFixture);
      // "é" is 2 bytes in UTF-8: 51 characters = 102 bytes
      await expect(
        registry.connect(issuer).issueCredential(ID_1, student.address, HASH, "é".repeat(51))
      ).to.be.revertedWith("Title must be at most 100 bytes");
    });
  });

  describe("reading", function () {
    it("anyone can read an existing credential", async function () {
      const { registry, outsider, student } = await loadFixture(issuedFixture);
      const c = await registry.connect(outsider).getCredential(ID_1);
      expect(c.studentAddress).to.equal(student.address);
    });

    it("credentialExists is true for issued and false for unknown IDs", async function () {
      const { registry } = await loadFixture(issuedFixture);
      expect(await registry.credentialExists(ID_1)).to.equal(true);
      expect(await registry.credentialExists(ID_UNKNOWN)).to.equal(false);
    });

    it("getCredential reverts for an unknown ID", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.getCredential(ID_UNKNOWN)).to.be.revertedWith("Credential does not exist");
    });
  });

  describe("revocation", function () {
    it("original issuer can revoke; event emitted; only `revoked` changes", async function () {
      const { registry, issuer } = await loadFixture(issuedFixture);
      const before = await registry.getCredential(ID_1);

      await expect(registry.connect(issuer).revokeCredential(ID_1))
        .to.emit(registry, "CredentialRevoked")
        .withArgs(ID_1, issuer.address);

      const after = await registry.getCredential(ID_1);
      expect(after.revoked).to.equal(true);
      expect(after.credentialId).to.equal(before.credentialId);
      expect(after.studentAddress).to.equal(before.studentAddress);
      expect(after.issuerAddress).to.equal(before.issuerAddress);
      expect(after.documentHash).to.equal(before.documentHash);
      expect(after.title).to.equal(before.title);
      expect(after.issuedAt).to.equal(before.issuedAt);
    });

    it("admin can revoke a credential issued by someone else", async function () {
      const { registry, admin } = await loadFixture(issuedFixture);
      await expect(registry.connect(admin).revokeCredential(ID_1))
        .to.emit(registry, "CredentialRevoked")
        .withArgs(ID_1, admin.address);
      expect((await registry.getCredential(ID_1)).revoked).to.equal(true);
    });

    it("revoked credentials stay in the student's list", async function () {
      const { registry, issuer, student } = await loadFixture(issuedFixture);
      await registry.connect(issuer).revokeCredential(ID_1);
      expect(await registry.getCredentialsByStudent(student.address)).to.deep.equal([ID_1]);
    });

    it("rejects revocation by an unauthorized wallet", async function () {
      const { registry, outsider } = await loadFixture(issuedFixture);
      await expect(registry.connect(outsider).revokeCredential(ID_1)).to.be.revertedWith(
        "Only the original issuer or admin can revoke"
      );
    });

    it("rejects revocation by the student (holder)", async function () {
      const { registry, student } = await loadFixture(issuedFixture);
      await expect(registry.connect(student).revokeCredential(ID_1)).to.be.revertedWith(
        "Only the original issuer or admin can revoke"
      );
    });

    it("rejects revocation by a different authorized issuer", async function () {
      const { registry, admin, otherIssuer } = await loadFixture(issuedFixture);
      await registry.connect(admin).addIssuer(otherIssuer.address);
      await expect(registry.connect(otherIssuer).revokeCredential(ID_1)).to.be.revertedWith(
        "Only the original issuer or admin can revoke"
      );
    });

    it("rejects a second revocation", async function () {
      const { registry, issuer } = await loadFixture(issuedFixture);
      await registry.connect(issuer).revokeCredential(ID_1);
      await expect(registry.connect(issuer).revokeCredential(ID_1)).to.be.revertedWith(
        "Credential is already revoked"
      );
    });

    it("rejects revoking an unknown credential", async function () {
      const { registry, admin } = await loadFixture(deployFixture);
      await expect(registry.connect(admin).revokeCredential(ID_UNKNOWN)).to.be.revertedWith(
        "Credential does not exist"
      );
    });
  });

  describe("issuer removal", function () {
    it("blocks future issuance but keeps old records", async function () {
      const { registry, admin, issuer, student } = await loadFixture(issuedFixture);
      await registry.connect(admin).removeIssuer(issuer.address);

      await expect(
        registry.connect(issuer).issueCredential(ID_2, student.address, HASH, TITLE)
      ).to.be.revertedWith("Caller is not an authorized issuer");

      const c = await registry.getCredential(ID_1);
      expect(c.issuerAddress).to.equal(issuer.address);
      expect(c.revoked).to.equal(false);
    });

    it("a removed issuer can no longer revoke its earlier credentials, but the admin can", async function () {
      const { registry, admin, issuer } = await loadFixture(issuedFixture);
      await registry.connect(admin).removeIssuer(issuer.address);

      await expect(registry.connect(issuer).revokeCredential(ID_1)).to.be.revertedWith(
        "Only the original issuer or admin can revoke"
      );
      expect((await registry.getCredential(ID_1)).revoked).to.equal(false);

      await expect(registry.connect(admin).revokeCredential(ID_1))
        .to.emit(registry, "CredentialRevoked")
        .withArgs(ID_1, admin.address);
      expect((await registry.getCredential(ID_1)).revoked).to.equal(true);
    });

    it("an issuer that is authorized again regains the right to revoke its own credentials", async function () {
      const { registry, admin, issuer } = await loadFixture(issuedFixture);
      await registry.connect(admin).removeIssuer(issuer.address);
      await registry.connect(admin).addIssuer(issuer.address);
      await registry.connect(issuer).revokeCredential(ID_1);
      expect((await registry.getCredential(ID_1)).revoked).to.equal(true);
    });
  });
});
